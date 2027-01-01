import { describe, expect, it } from "vitest";

import {
	isAhead,
	isOpen,
	type Line,
	linesOf,
	rinsesToday,
	rinseState,
	startsAt,
	stepsToTell,
} from "./bottoming";
import { type Assistant, defaultAssistant, type Prep } from "./model";

const at = (hour: number, minute = 0) =>
	new Date(2027, 0, 2, hour, minute).getTime();
const prep = (more: Partial<Prep> = {}): Prep => ({
	...{ kind: "prep", at: at(21), plan: null, later: 0, off: [], done: {} },
	...{ rinses: [], skipWait: false, extra: false, stopped: false },
	...more,
});
const lines = (
	now: number,
	{
		own = {},
		of = {},
		helper = false,
		stool = false,
	}: {
		own?: Partial<Assistant>;
		of?: Partial<Prep>;
		helper?: boolean;
		stool?: boolean;
	} = {},
): Line[] =>
	linesOf({
		...{ assistant: { ...defaultAssistant, ...own }, prep: prep(of) },
		...{ helperHours: 2, hasHelper: helper, hasStool: stool, now },
	});
const clock = (time: number | null) =>
	time === null
		? null
		: `${new Date(time).getHours()}:${String(new Date(time).getMinutes()).padStart(2, "0")}`;
const short = (all: Line[]) =>
	all.map(({ id, from, until }) => [id, clock(from), clock(until)]);

describe("the timeline", () => {
	it("is the guide, by the clock, without any medicine", () => {
		expect(short(lines(at(12)))).toEqual([
			["meal", "18:00", null],
			["toilet", "18:30", "19:00"],
			["rinse", "19:30", "20:15"],
			["stop", "20:15", null],
			["meet", "21:00", null],
		]);
		expect(defaultAssistant).toMatchObject({
			...{ on: false, useHelper: false, useStool: false },
			...{ rinses: 2, most: 3, waitSeconds: 450, discreet: true },
		});
	});

	it("has the medicines once he wants them", () => {
		const ids = (own = {}) =>
			short(lines(at(12), { helper: true, stool: true, own })).filter(
				([id]) => id === "helper" || id === "stool",
			);
		expect(ids()).toEqual([
			["stool", "18:00", null],
			["helper", "19:00", null],
		]);
		expect(ids({ stoolBefore: 60 })[1]).toEqual(["stool", "20:00", null]);
	});

	it("moves along when he is late, and with the meal he really had", () => {
		expect(startsAt(prep({ later: 30 }))).toBe(at(21, 30));
		expect(short(lines(at(12), { of: { later: 30 } }))[0]).toEqual([
			...["meal", "18:30", null],
		]);
		expect(
			short(lines(at(19), { of: { done: { meal: at(18, 20) } } }))[1],
		).toEqual(["toilet", "18:50", "19:20"]);
	});

	it("leaves out what he does not want", () => {
		const ids = lines(at(12), { of: { off: ["toilet"] } }).map(
			({ id }) => id,
		);
		expect(ids).toEqual(["meal", "rinse", "stop", "meet"]);
	});

	it("says what is due, and nothing twice", () => {
		const now = (time: number, of: Partial<Prep> = {}) =>
			lines(time, { of })
				.filter(({ state }) => state === "now")
				.map(({ id }) => id);
		expect(now(at(17))).toEqual([]);
		expect(now(at(18, 10))).toEqual(["meal"]);
		expect(now(at(19, 40))).toEqual(["rinse"]);
		expect(now(at(20, 30))).toEqual(["stop"]);
		expect(now(at(21, 5))).toEqual([]);
		expect(now(at(18, 10), { done: { meal: at(18, 5) } })).toEqual([]);
		// Nothing from before comes back once the rinse is done.
		expect(now(at(19, 55), { done: { rinse: at(19, 50) } })).toEqual([]);
		expect(
			lines(at(19, 40), { helper: true })
				.filter(({ state }) => state === "now")
				.map(({ id }) => id),
		).toEqual(["helper", "rinse"]);
	});

	it("is on the screen from shortly before until a while after", () => {
		const open = (time: number, of: Partial<Prep> = {}) =>
			isOpen(prep(of), { lines: lines(time, { of }), now: time });
		expect(open(at(17))).toBe(false);
		expect(open(at(17, 35))).toBe(true);
		expect(open(at(21, 30))).toBe(true);
		expect(open(at(22, 30))).toBe(false);
		expect(open(at(19), { stopped: true })).toBe(false);
		expect(isAhead(prep(), at(9))).toBe(true);
	});

	it("tells only what is still to come", () => {
		const told = (time: number, of: Partial<Prep> = {}) =>
			stepsToTell({
				...{ prep: prep(of), lines: lines(time, { of }), now: time },
			}).map(({ id }) => id);
		expect(told(at(12))).toEqual(["meal", "toilet", "rinse", "stop"]);
		expect(told(at(19, 40))).toEqual(["stop"]);
		expect(told(at(12), { stopped: true })).toEqual([]);
	});
});

describe("rinsing", () => {
	const state = (
		of: Partial<Prep>,
		{ now = at(19, 50), today = of.rinses?.length ?? 0 } = {},
	) =>
		rinseState({
			...{ assistant: defaultAssistant, prep: prep(of), today, now },
			until: at(20, 15),
		});
	const one = { at: at(19, 45), look: "particles" as const };

	it("waits between two, and stops after them", () => {
		expect(state({}).state).toBe("rinse");
		expect(state({ rinses: [one] })).toEqual({
			...{ state: "wait", waitUntil: at(19, 52) + 30_000 },
			canMore: false,
		});
		expect(state({ rinses: [one], skipWait: true }).state).toBe("rinse");
		expect(state({ rinses: [one] }, { now: at(19, 53) }).state).toBe(
			"rinse",
		);
		expect(state({ rinses: [one, one] })).toMatchObject({
			...{ state: "enough", canMore: true },
		});
	});

	it("is enough when it is clear", () => {
		const clear = { at: at(19, 45), look: "clear" as const };
		expect(state({ rinses: [clear] }).state).toBe("enough");
	});

	it("lets him have one more on this day, and never another", () => {
		const late = { now: at(20) };
		expect(state({ rinses: [one, one], extra: true }, late).state).toBe(
			"rinse",
		);
		expect(state({ rinses: [one, one, one], extra: true }, late)).toEqual({
			...{ state: "enough", waitUntil: null, canMore: false },
		});
		// Those for another meet on this day count as well.
		expect(state({}, { today: 3 }).state).toBe("enough");
		expect(
			rinsesToday(
				[
					prep({ rinses: [one] }),
					prep({ rinses: [one, { ...one, at: at(-5) }] }),
				],
				at(20),
			),
		).toBe(2);
	});

	it("is not for shortly before the meet", () => {
		expect(state({}, { now: at(20, 20) })).toMatchObject({
			...{ state: "late", canMore: false },
		});
	});
});
