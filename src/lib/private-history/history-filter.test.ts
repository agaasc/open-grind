import { describe, expect, it } from "vitest";

import {
	filtersHistory,
	hiding,
	type HistoryFacts,
	type HistoryFilter,
	NO_HISTORY_FILTER,
	passesHistoryFilter,
	passesInBrowse,
	togglingMark,
} from "./history-filter";

const stranger: HistoryFacts = {
	met: false,
	planned: false,
	step: null,
	verdict: null,
	no: null,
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

	it("shows any of several marks, and nobody else", () => {
		const marks = ["prospects", "again"] as const;
		expect(passes({ marks }, { step: "like" })).toBe(true);
		expect(passes({ marks }, { step: "like", no: "me" })).toBe(false);
		expect(passes({ marks }, { verdict: "regular" })).toBe(true);
		expect(passes({ marks }, { verdict: "maybe" })).toBe(false);
	});

	it("hides either side that said no", () => {
		const mine = hiding(NO_HISTORY_FILTER, { status: "noMe", on: true });
		expect(filtersHistory(mine)).toBe(true);
		expect(passes(mine, { no: "me" })).toBe(false);
		expect(passes(mine, { no: "him" })).toBe(true);
		expect(passes(mine)).toBe(true);
		const both = hiding(mine, { status: "noHim", on: true });
		expect(passes(both, { no: "him" })).toBe(false);
		expect(hiding(both, { status: "noHim", on: false })).toEqual(mine);
		// Hiding them and showing only them can not both be.
		const only = togglingMark(both, "noMe");
		expect(only).toEqual({ marks: ["noMe"], hide: ["noHim"] });
		expect(hiding(only, { status: "noMe", on: true }).marks).toEqual([]);
		expect(togglingMark(both, "dating").hide).toEqual(both.hide);
	});

	it("leaves a no out of Browse, unless he looks for them", () => {
		const inBrowse = (marks: HistoryFilter["marks"], no: "me" | null) =>
			passesInBrowse({
				filter: { marks, hide: [] },
				facts: { ...stranger, no },
				favorite: false,
			});
		expect(inBrowse([], null)).toBe(true);
		expect(inBrowse([], "me")).toBe(false);
		expect(inBrowse(["noMe"], "me")).toBe(true);
		expect(inBrowse(["noHim"], "me")).toBe(false);
	});

	it("finds favorites, relations and everyone in the journal", () => {
		const marks = ["favorite"] as const;
		expect(passes({ marks }, { favorite: true, met: true })).toBe(true);
		expect(passes({ marks })).toBe(false);
		const friend = { relation: "friend", met: true } as const;
		expect(passes({ marks: ["friend"] }, friend)).toBe(true);
		expect(passes({ marks: ["ex"] }, friend)).toBe(false);
		expect(passes({ marks: ["met"] }, friend)).toBe(true);
		expect(passes({ marks: ["inJournal"] }, { inJournal: true })).toBe(
			true,
		);
		expect(passes({ marks: ["inJournal"] }, { favorite: true })).toBe(
			false,
		);
	});
});
