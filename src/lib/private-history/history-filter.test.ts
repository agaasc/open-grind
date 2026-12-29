import { describe, expect, it } from "vitest";

import {
	filtersHistory,
	hiding,
	type HistoryFacts,
	type HistoryFilter,
	NO_HISTORY_FILTER,
	passesHistoryFilter,
	togglingMark,
} from "./history-filter";

const stranger: HistoryFacts = {
	hookedUp: false,
	status: null,
	relation: null,
	inJournal: false,
};
const passes = (
	filter: Partial<HistoryFilter>,
	{
		favorite = false,
		...facts
	}: Partial<HistoryFacts> & { favorite?: boolean } = {},
) =>
	passesHistoryFilter({
		filter: { ...NO_HISTORY_FILTER, ...filter },
		facts: { ...stranger, ...facts },
		favorite,
	});

describe("the history filter", () => {
	it("lets everyone through while nothing is chosen", () => {
		expect(filtersHistory(NO_HISTORY_FILTER)).toBe(false);
		expect(passes({})).toBe(true);
	});

	it("shows any of several statuses, and nobody else", () => {
		const marks = ["met", "dating"] as const;
		expect(passes({ marks }, { status: "dating" })).toBe(true);
		expect(passes({ marks }, { status: "notForMe" })).toBe(false);
	});

	it("hides either side that is not interested", () => {
		const mine = hiding(NO_HISTORY_FILTER, {
			...{ status: "notForMe", on: true },
		});
		expect(filtersHistory(mine)).toBe(true);
		expect(passes(mine, { status: "notForMe" })).toBe(false);
		expect(passes(mine, { status: "notIntoMe" })).toBe(true);
		expect(passes(mine)).toBe(true);
		const both = hiding(mine, { status: "notIntoMe", on: true });
		expect(passes(both, { status: "notForMe" })).toBe(false);
		expect(passes(both, { status: "notIntoMe" })).toBe(false);
		expect(hiding(both, { status: "notIntoMe", on: false })).toEqual(mine);
		// Hiding them and showing only them can not both be.
		const only = togglingMark(both, "notForMe");
		expect(only).toEqual({ marks: ["notForMe"], hide: ["notIntoMe"] });
		expect(hiding(only, { status: "notForMe", on: true }).marks).toEqual(
			[],
		);
		expect(togglingMark(both, "dating").hide).toEqual(both.hide);
	});

	it("finds favorites without a status, and everyone in the journal", () => {
		const marks = ["favorite"] as const;
		expect(passes({ marks }, { favorite: true })).toBe(true);
		expect(passes({ marks })).toBe(false);
		expect(passes({ marks }, { favorite: true, status: "met" })).toBe(
			false,
		);
		const friend = { relation: "friend", status: "met" } as const;
		expect(passes({ marks: ["friend"] }, friend)).toBe(true);
		expect(passes({ marks: ["ex"] }, friend)).toBe(false);
		expect(passes({ marks: ["inJournal"] }, { inJournal: true })).toBe(
			true,
		);
		expect(passes({ marks: ["inJournal"] }, { favorite: true })).toBe(
			false,
		);
		expect(
			passes({ marks: ["met"] }, { hookedUp: true, status: "dating" }),
		).toBe(true);
	});
});
