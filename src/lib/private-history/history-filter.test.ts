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
	relation: null,
	inJournal: false,
	tastes: {},
	likesMyKinks: false,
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

	it("wants every chosen taste to fit, beside any status", () => {
		const tastes = { Feet: "likes", Bareback: "dislikes" } as const;
		expect(
			filtersHistory({ ...NO_HISTORY_FILTER, tastes: { ...tastes } }),
		).toBe(true);
		expect(passes({ tastes }, { tastes })).toBe(true);
		expect(passes({ tastes }, { tastes: { Feet: "likes" } })).toBe(false);
		expect(passes({ tastes })).toBe(false);
		expect(
			passes({ tastes, marks: ["met"] }, { tastes, hookedUp: false }),
		).toBe(false);
	});

	it("finds whoever likes one of his own kinks", () => {
		expect(passes({ myKinks: true }, { likesMyKinks: true })).toBe(true);
		expect(passes({ myKinks: true })).toBe(false);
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
