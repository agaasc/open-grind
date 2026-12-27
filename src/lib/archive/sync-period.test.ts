import { expect, it } from "vitest";

import { isDue, readPeriod, RETRY_MS, syncPeriods } from "./sync-period";

const MINUTE = 60_000;
const now = 1_000 * MINUTE;
const due = (options: Partial<Parameters<typeof isDue>[0]>) =>
	isDue({
		...{ period: 60, parts: ["settings"], done: {}, triedAt: 0, now },
		...options,
	});

it("remembers each choice, and starts with every hour", () => {
	for (const period of syncPeriods)
		expect(readPeriod(String(period))).toBe(period);
	expect(readPeriod(null)).toBe(60);
	expect(readPeriod("7")).toBe(60);
});

it("waits for the period", () => {
	expect(due({})).toBe(true);
	expect(due({ done: { settings: now - 59 * MINUTE } })).toBe(false);
	expect(due({ done: { settings: now - 60 * MINUTE } })).toBe(true);
	expect(due({ done: { settings: now + MINUTE } })).toBe(true);
	expect(due({ period: null })).toBe(false);
});

it("does not miss what is open only now and then", () => {
	const done = { settings: now - MINUTE };
	expect(due({ done })).toBe(false);
	expect(due({ done, parts: ["settings", "journal"] })).toBe(true);
});

it("pauses after a failure", () => {
	expect(due({ triedAt: now - RETRY_MS + 1 })).toBe(false);
	expect(due({ triedAt: now - RETRY_MS })).toBe(true);
});
