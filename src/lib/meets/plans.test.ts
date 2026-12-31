import { describe, expect, it } from "vitest";

import { planSchema } from "#lib/private-history/model.ts";
import {
	askAt,
	choiceOf,
	letDowns,
	overAt,
	remindAt,
	toAsk,
	tooClose,
	upcoming,
	whenFor,
} from "./plans";

/** A Wednesday. */
const NOW = new Date(2026, 11, 16, 18, 2).getTime();
const at = (day: number, hour = 0, minute = 0) =>
	new Date(2026, 11, day, hour, minute).getTime();
const plan = (id: string, fields: object) =>
	planSchema.parse({
		...{ kind: "plan", id, people: ["theo"] },
		...{ createdAt: 1, updatedAt: 1, ...fields },
	});
const tonight = plan("tonight", { at: at(16, 22), time: "time" });
const saturday = plan("saturday", { at: at(19), time: "weekend" });
const open = plan("open", {});
const yesterday = plan("yesterday", { at: at(15, 23), time: "time" });
const ids = (plans: { id: string }[]) => plans.map(({ id }) => id);

describe("plans", () => {
	it("come soonest first, and those without a day at the end", () => {
		const all = [open, saturday, tonight, yesterday];
		expect(ids(upcoming(all, NOW))).toEqual([
			...["tonight", "saturday", "open"],
		]);
		expect(ids(toAsk(all, NOW))).toEqual(["yesterday"]);
		expect(toAsk([{ ...yesterday, outcome: "heCancelled" }], NOW)).toEqual(
			[],
		);
	});

	it("are asked about once they are over", () => {
		expect(overAt(tonight)).toBe(at(17, 0));
		expect(overAt({ at: at(16), time: "day" })).toBe(at(17, 5));
		expect(overAt(saturday)).toBe(at(21, 5));
		expect(overAt(open)).toBeNull();
		expect(askAt(tonight)).toBe(at(17, 1));
		expect(askAt({ at: at(16), time: "day" })).toBe(at(17, 12));
	});

	it("warn of another one at nearly the same time", () => {
		const close = (hour: number, id: string | null = null) =>
			tooClose({
				...{ plans: [tonight, saturday], id },
				...{ at: at(16, hour), time: "time" },
			})?.id ?? null;
		expect(close(21)).toBe("tonight");
		expect(close(20)).toBeNull();
		expect(close(21, "tonight")).toBeNull();
	});

	it("know who cancelled or did not show up", () => {
		const outcomes = ["heCancelled", "noShow", "iCancelled", "met"];
		const all = outcomes.map((outcome) => plan(outcome, { outcome }));
		expect(letDowns(all, "theo")).toBe(2);
		expect(letDowns(all, "marco")).toBe(0);
	});
});

describe("reminders", () => {
	const settings = { remind: true, before: "60" } as const;

	it("come before the meet, or in the morning", () => {
		expect(remindAt(tonight, settings)).toBe(at(16, 21));
		expect(remindAt(tonight, { ...settings, before: "120" })).toBe(
			at(16, 20),
		);
		const own = { ...tonight, remindBefore: "30" as const };
		expect(remindAt(own, settings)).toBe(at(16, 21, 30));
		expect(remindAt(tonight, { ...settings, before: "morning" })).toBe(
			at(16, 9),
		);
		const early = { ...tonight, at: at(16, 8) };
		expect(remindAt(early, { ...settings, before: "morning" })).toBe(
			at(16, 7),
		);
		expect(remindAt(saturday, settings)).toBe(at(19, 9));
	});

	it("do not come where he does not want them", () => {
		expect(remindAt({ ...tonight, remind: false }, settings)).toBeNull();
		expect(remindAt(tonight, { ...settings, remind: false })).toBeNull();
		expect(remindAt(open, settings)).toBeNull();
	});
});

describe("when it is", () => {
	const when = (
		choice: Parameters<typeof whenFor>[0],
		minutes: number | null = null,
		day?: number,
	) => whenFor(choice, { now: NOW, minutes, ...(day && { day }) });

	it("means a day, and with a time that as well", () => {
		expect(when("now")).toEqual({ at: at(16, 18, 5), time: "time" });
		expect(when("tonight")).toEqual({ at: at(16), time: "day" });
		expect(when("tonight", 22 * 60)).toEqual({
			...{ at: at(16, 22), time: "time" },
		});
		expect(when("tomorrow", 90)).toEqual({
			...{ at: at(17, 1, 30), time: "time" },
		});
		expect(when("weekend")).toEqual({ at: at(19), time: "weekend" });
		expect(when("day", null, at(24, 5))).toEqual({
			...{ at: at(24), time: "day" },
		});
	});

	it("is told back in the same words", () => {
		expect(choiceOf(tonight, NOW)).toBe("tonight");
		expect(choiceOf(when("tomorrow"), NOW)).toBe("tomorrow");
		expect(choiceOf(saturday, NOW)).toBe("weekend");
		expect(choiceOf(when("day", null, at(24)), NOW)).toBe("day");
		expect(choiceOf(open, NOW)).toBeNull();
	});
});
