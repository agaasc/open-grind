import { describe, expect, it } from "vitest";

import {
	type Meeting,
	meetingSchema,
	type Plan,
	planSchema,
} from "#lib/private-history/model.ts";
import { lastMeets, numbers } from "./people";
import { askAt, overAt, toAsk } from "./plans";
import { remindersFor } from "./reminders";
import {
	countMeets,
	dayNumber,
	daysOf,
	isRunning,
	meetRows,
	morningsToAsk,
	nightsOf,
	sessionsOf,
	type Stay,
	startStay,
	staysOf,
} from "./stays";

const on = (day: number, hour = 0, minute = 0) =>
	new Date(2027, 0, day, hour, minute).getTime();

const plan = (more: Partial<Plan> = {}): Plan =>
	planSchema.parse({
		...{ kind: "plan", v: 2, id: "stay", people: ["leo"] },
		...{ at: on(2, 12), time: "time", until: on(5, 10) },
		...{ createdAt: 1, updatedAt: 1 },
		...more,
	});
const STAY = plan() as Stay;
const meet = (id: string, at: number, more: Partial<Meeting> = {}): Meeting =>
	meetingSchema.parse({
		...{ kind: "meeting", v: 2, id, at, people: ["leo"] },
		...{ createdAt: 1, updatedAt: 1 },
		...more,
	});
const SETTINGS = {
	...{ remind: false, remindBefore: "60" as const, remindOwnText: false },
	...{ remindText: "", askIfMet: true },
};

describe("several days with someone", () => {
	const inside = [meet("a", on(2, 13)), meet("b", on(3, 1))];
	const outside = [
		meet("before", on(1, 20)),
		meet("later", on(6, 20)),
		meet("other", on(3, 20), { people: ["sam"] }),
		meet("hi", on(3, 9), { what: ["hi"] }),
	];

	it("has what was logged with him in that time, a bit around it too", () => {
		const early = meet("early", on(2, 10));
		expect(
			sessionsOf(STAY, [...inside, early, ...outside]).map(
				({ id }) => id,
			),
		).toEqual(["a", "b", "early"]);
		expect(
			sessionsOf(STAY, [
				meet("three", on(4), { people: ["sam", "leo"] }),
			]),
		).toHaveLength(1);
	});

	it("counts as one meet, and the sex apart", () => {
		const all = [...inside, ...outside];
		expect(countMeets(all, [STAY])).toBe(4);
		const last = lastMeets(all, [STAY]);
		expect(last.get("leo")).toEqual({ at: on(6, 20), count: 3, sex: 4 });
		expect(last.get("sam")).toEqual({ at: on(3, 20), count: 1, sex: null });
		expect(
			numbers({
				...{ people: [], meetings: all, stays: [STAY] },
				now: on(31),
			}).month,
		).toBe(4);
	});

	it("is one line in a list, also without a word on what they did", () => {
		const rows = meetRows([...inside, outside[1]!], [STAY]);
		expect(rows.map(({ stay, meeting }) => (stay ?? meeting)?.id)).toEqual([
			"later",
			"stay",
		]);
		expect(meetRows([], [STAY])).toEqual([]);
		expect(meetRows([], [plan({ outcome: "met" }) as Stay])).toHaveLength(
			1,
		);
		expect(staysOf([plan({ outcome: "noShow" })])).toEqual([]);
	});

	it("runs from when he comes until he leaves", () => {
		expect(isRunning(STAY, on(2, 11))).toBe(false);
		expect(isRunning(STAY, on(2, 12))).toBe(true);
		expect(isRunning(STAY, on(5, 10))).toBe(false);
		expect(isRunning(plan({ outcome: "met" }) as Stay, on(3))).toBe(false);
		expect(daysOf(STAY)).toEqual([on(2), on(3), on(4), on(5)]);
		expect(nightsOf(STAY)).toBe(3);
		expect(dayNumber(STAY, on(3, 15))).toBe(2);
	});

	it("is asked about once, after he has left", () => {
		expect(overAt(STAY)).toBe(on(5, 10));
		expect(askAt(STAY)).toBe(on(5, 13));
		expect(toAsk([STAY], on(4))).toEqual([]);
		expect(toAsk([STAY], on(5, 11))).toEqual([STAY]);
	});

	it("asks in the morning, unless the night was logged", () => {
		expect(morningsToAsk(STAY, [])).toEqual([on(3, 11), on(4, 11)]);
		expect(morningsToAsk(STAY, inside)).toEqual([on(4, 11)]);
		// In the afternoon was not last night.
		expect(morningsToAsk(STAY, [meet("a", on(2, 13))])).toHaveLength(2);
		const kinds = (of: Plan) =>
			remindersFor({
				...{ plans: [of], meetings: inside, settings: SETTINGS },
				now: on(2, 13),
			}).map(({ kind }) => kind);
		expect(kinds(STAY)).toEqual(["log", "after"]);
		expect(kinds(plan({ askToLog: false }))).toEqual(["after"]);
	});

	it("begins at noon for two nights when nothing else is said", () => {
		expect(startStay(null, on(1, 0, 24))).toEqual({
			...{ at: on(2, 12), until: on(4, 10) },
		});
		expect(startStay(on(8, 19), on(1)).at).toBe(on(8, 19));
	});
});
