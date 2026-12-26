import { describe, expect, it } from "vitest";

import {
	filtersHistory,
	type HistoryFacts,
	type HistoryFilter,
	NO_HISTORY_FILTER,
	passesHistoryFilter,
} from "./history-filter";

const stranger: HistoryFacts = {
	hookedUp: false,
	status: null,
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

	it("shows any of several statuses, but only with all the rest", () => {
		const marks = ["met", "dating"] as const;
		expect(passes({ marks }, { status: "dating" })).toBe(true);
		expect(passes({ marks }, { status: "notForMe" })).toBe(false);
		expect(passes({ marks, hookedUp: true }, { status: "met" })).toBe(
			false,
		);
	});

	it("finds favorites without a status, and everyone in the journal", () => {
		const marks = ["favorite"] as const;
		expect(passes({ marks }, { favorite: true })).toBe(true);
		expect(passes({ marks })).toBe(false);
		expect(passes({ marks }, { favorite: true, status: "met" })).toBe(
			false,
		);
		expect(passes({ marks: ["inJournal"] }, { inJournal: true })).toBe(
			true,
		);
		expect(passes({ marks: ["inJournal"] }, { favorite: true })).toBe(
			false,
		);
		expect(passes({ marks: ["met", "favorite"] }, { status: "met" })).toBe(
			true,
		);
	});
});
