import { describe, expect, it } from "vitest";

import {
	filtersHistory,
	hidingNotForMe,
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

	it("hides those he is not interested in, and only them", () => {
		const hiding = hidingNotForMe({ ...NO_HISTORY_FILTER }, true);
		expect(filtersHistory(hiding)).toBe(true);
		expect(passes(hiding, { status: "notForMe" })).toBe(false);
		expect(passes(hiding, { status: "notIntoMe" })).toBe(true);
		expect(passes(hiding)).toBe(true);
		// Hiding them and showing only them can not both be.
		const only = togglingMark(hiding, "notForMe");
		expect(only).toEqual({ marks: ["notForMe"], hideNotForMe: false });
		expect(hidingNotForMe(only, true)).toEqual(hiding);
		expect(togglingMark(hiding, "dating").hideNotForMe).toBe(true);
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
