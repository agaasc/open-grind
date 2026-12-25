import { describe, expect, it } from "vitest";

import { dayKey, monthWeeks, shiftMonth, startOnDay } from "./calendar";

describe("the calendar", () => {
	it("starts its weeks on Monday", () => {
		// 1 December 2026 is a Tuesday.
		const weeks = monthWeeks({ year: 2026, month: 11 });
		expect(weeks).toHaveLength(5);
		expect(weeks[0]![0]).toBeNull();
		expect(weeks[0]![1]!.getDate()).toBe(1);
		expect(weeks[4]![3]!.getDate()).toBe(31);
		expect(weeks[4]!.slice(4)).toEqual([null, null, null]);
	});

	it("shows every day of a leap February", () => {
		const days = monthWeeks({ year: 2028, month: 1 }).flat();
		expect(days.filter((day) => day !== null)).toHaveLength(29);
	});

	it("goes over the end of the year", () => {
		const december = { year: 2026, month: 11 };
		expect(shiftMonth(december, 1)).toEqual({ year: 2027, month: 0 });
		expect(shiftMonth({ year: 2027, month: 0 }, -1)).toEqual(december);
	});

	it("begins a meeting now today and in the evening on other days", () => {
		const now = new Date(2026, 11, 25, 13, 5, 30);
		const today = new Date(startOnDay(new Date(2026, 11, 25), now));
		expect([today.getHours(), today.getMinutes()]).toEqual([13, 5]);
		const before = startOnDay(new Date(2026, 11, 12), now);
		expect(dayKey(before)).toBe("2026-11-12");
		expect(new Date(before).getHours()).toBe(20);
	});
});
