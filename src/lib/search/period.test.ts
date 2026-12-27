import { describe, expect, it } from "vitest";

import type { CachedChat } from "#lib/chat-cache/model.ts";
import { findMessages } from "./find";
import { dayOf, isWithin, lastDays, orderedPeriod } from "./period";

const at = (day: number, hour = 12) =>
	new Date(2026, 11, day, hour, 0).getTime();

describe("a period of days", () => {
	it("holds the whole of its first and last day", () => {
		const period = { from: "2026-12-24", to: "2026-12-25" };
		expect(isWithin(at(23, 23), period)).toBe(false);
		expect(isWithin(at(24, 0), period)).toBe(true);
		expect(isWithin(at(25, 23), period)).toBe(true);
		expect(isWithin(at(26, 0), period)).toBe(false);
	});

	it("may be open at either end", () => {
		expect(isWithin(at(1), { from: null, to: "2026-12-02" })).toBe(true);
		expect(isWithin(at(9), { from: "2026-12-02", to: null })).toBe(true);
	});

	it("is put in order, and is nothing without a day", () => {
		expect(orderedPeriod({ from: "2026-12-09", to: "2026-12-02" })).toEqual(
			{
				...{ from: "2026-12-02", to: "2026-12-09" },
			},
		);
		expect(orderedPeriod({ from: null, to: null })).toBeNull();
	});

	it("counts today as one of the last days", () => {
		const now = new Date(2026, 0, 3, 1);
		expect(lastDays(7, now)).toEqual({
			...{ from: "2025-12-28", to: "2026-01-03" },
		});
		expect(dayOf(now)).toBe("2026-01-03");
	});
});

describe("messages from a period", () => {
	const chat = {
		...{ id: "1:2", name: "Marco", photo: null },
		messages: [
			{ id: "c", at: at(26), mine: true, text: "Coffee today?" },
			{ id: "b", at: at(24), mine: false, text: null },
			{ id: "a", at: at(24, 9), mine: false, text: "Coffee?" },
		],
	} as unknown as CachedChat;
	const period = { from: "2026-12-24", to: "2026-12-24" };
	const ids = (needle: string | null) =>
		findMessages({ chats: [chat], needle, period, limit: 9 }).hits.map(
			({ message }) => message.id,
		);

	it("are all of that day without a word, photos too", () => {
		expect(ids(null)).toEqual(["b", "a"]);
	});

	it("are only those with the word when there is one", () => {
		expect(ids("coffee")).toEqual(["a"]);
	});
});
