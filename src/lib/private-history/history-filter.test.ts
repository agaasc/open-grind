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
	texted: false,
	replied: null,
	status: null,
};
const passes = (
	filter: Partial<HistoryFilter>,
	facts: Partial<HistoryFacts> = {},
) =>
	passesHistoryFilter({
		filter: { ...NO_HISTORY_FILTER, ...filter },
		facts: { ...stranger, ...facts },
	});

describe("the history filter", () => {
	it("lets everyone through while nothing is chosen", () => {
		expect(filtersHistory(NO_HISTORY_FILTER)).toBe(false);
		expect(passes({})).toBe(true);
	});

	it("tells who was texted from who was not", () => {
		expect(passes({ texted: false })).toBe(true);
		expect(passes({ texted: false }, { texted: true })).toBe(false);
		expect(passes({ texted: true }, { texted: true })).toBe(true);
	});

	it("tells who answered from who did not, and from who was never texted", () => {
		expect(passes({ replied: true }, { replied: true })).toBe(true);
		expect(passes({ replied: true }, { replied: false })).toBe(false);
		expect(passes({ replied: true })).toBe(false);
		expect(passes({ replied: false }, { replied: false })).toBe(true);
		expect(passes({ replied: false })).toBe(false);
	});

	it("shows any of several statuses, but only with all the rest", () => {
		const statuses = ["met", "dating"] as const;
		expect(passes({ statuses }, { status: "dating" })).toBe(true);
		expect(passes({ statuses }, { status: "notForMe" })).toBe(false);
		expect(passes({ statuses, hookedUp: true }, { status: "met" })).toBe(
			false,
		);
	});
});
