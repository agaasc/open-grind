import { describe, expect, it } from "vitest";

import {
	dailyDoses,
	daysOf,
	dosesPerMonth,
	openToday,
	pillsLeft,
	regularity,
	runsLow,
} from "./doses";
import { type Dose, doseId, type Medicine, type WithId } from "./model";
import { HOUR } from "./rules";

const at = (text: string) => new Date(text).getTime();
const prep: WithId<Medicine> = {
	...{ id: "prep", kind: "medicine", use: "prepDaily", name: "PrEP" },
	...{ times: [22 * 60], pills: 1, left: null, leftAt: 0, warnDays: 7 },
	...{ alert: true, boosted: false, paused: false },
	since: at("2026-12-01T00:00"),
};
const dose = (due: number, state: Dose["state"], when = due): WithId<Dose> => ({
	id: doseId("prep", due),
	...{ kind: "dose", medicine: "prep", due, state, at: when, pills: 1 },
});
const ten = (day: number) =>
	at(`2026-12-${String(day).padStart(2, "0")}T22:00`);

describe("daily doses", () => {
	it("has one for each time of each day, not before it began", () => {
		const found = dailyDoses({
			medicines: [{ ...prep, times: [8 * 60, 22 * 60] }],
			doses: [],
			from: at("2026-11-30T00:00"),
			to: at("2026-12-02T12:00"),
		});
		expect(found.map(({ due }) => due)).toEqual([
			at("2026-12-01T08:00"),
			ten(1),
			at("2026-12-02T08:00"),
		]);
	});

	it("keeps the hour when the clocks change", () => {
		const found = dailyDoses({
			medicines: [{ ...prep, since: 0 }],
			doses: [],
			from: at("2026-10-24T00:00"),
			to: at("2026-10-26T23:00"),
		});
		expect(found.map(({ due }) => new Date(due).getHours())).toEqual([
			22, 22, 22,
		]);
	});

	it("still shows the one of last night in the morning", () => {
		const morning = at("2026-12-29T07:00");
		expect(
			openToday({ medicines: [prep], doses: [], now: morning }).map(
				({ due }) => due,
			),
		).toEqual([ten(28), ten(29)]);
		expect(
			openToday({
				medicines: [prep],
				doses: [dose(ten(28), "taken"), dose(ten(29), "skipped")],
				now: morning,
			}),
		).toEqual([]);
	});

	it("moves one for this day only", () => {
		const [today] = openToday({
			medicines: [prep],
			doses: [dose(ten(29), "moved", ten(29) + HOUR)],
			now: at("2026-12-29T12:00"),
		});
		expect(today).toMatchObject({ due: ten(29), at: ten(29) + HOUR });
	});

	it("does not ask for a paused one or one after a meet", () => {
		const medicines = [
			{ ...prep, paused: true },
			{ ...prep, id: "doxy", use: "doxy" as const },
		];
		expect(openToday({ medicines, doses: [], now: ten(3) })).toEqual([]);
	});
});

describe("pills left", () => {
	const counted = { ...prep, left: 30, leftAt: ten(20) + 1 };

	it("takes off what was taken since they were counted", () => {
		const doses = [
			dose(ten(20), "taken"),
			dose(ten(21), "taken"),
			dose(ten(22), "skipped"),
			{ ...dose(ten(23), "taken"), pills: 2 },
		];
		expect(pillsLeft({ medicine: counted, doses })).toBe(27);
		expect(pillsLeft({ medicine: prep, doses })).toBeNull();
	});

	it("runs low by days, and for one after a meet with the last dose", () => {
		expect(runsLow({ medicine: counted, left: 8 })).toBe(false);
		expect(runsLow({ medicine: counted, left: 7 })).toBe(true);
		const doxy = { ...prep, use: "doxy" as const, pills: 2 };
		expect(runsLow({ medicine: doxy, left: 4 })).toBe(false);
		expect(runsLow({ medicine: doxy, left: 2 })).toBe(true);
	});
});

describe("history", () => {
	const now = at("2026-12-05T12:00");
	const doses = [
		dose(ten(1), "taken"),
		dose(ten(2), "taken", ten(2) + 3 * HOUR),
		dose(ten(4), "skipped"),
	];

	it("says for each day what became of it", () => {
		const days = daysOf({ medicine: prep, doses, month: now, now });
		expect(days).toHaveLength(31);
		expect(days.slice(0, 6).map(({ state }) => state)).toEqual([
			...["taken", "late", "missed", "skipped", "none", "none"],
		]);
		expect(regularity(days)).toEqual({
			percent: 50,
			taken: 2,
			missed: 2,
		});
	});

	it("says nothing where nothing was due", () => {
		expect(regularity([{ state: "none" }])).toBeNull();
	});

	it("counts doses by month", () => {
		expect(
			dosesPerMonth({ medicine: "prep", doses, now, months: 2 }).map(
				({ count }) => count,
			),
		).toEqual([0, 2]);
	});
});
