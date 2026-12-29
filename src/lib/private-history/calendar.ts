import type { Meeting } from "./model";

export type CalendarMonth = { year: number; month: number };

export const dayKey = (at: number | Date): string => {
	const date = new Date(at);
	return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
};

export const monthOf = (at: number | Date): CalendarMonth => {
	const date = new Date(at);
	return { year: date.getFullYear(), month: date.getMonth() };
};

export function shiftMonth(
	{ year, month }: CalendarMonth,
	by: number,
): CalendarMonth {
	return monthOf(new Date(year, month + by, 1));
}

/** Weeks from Monday to Sunday, null for days of another month. */
export function monthWeeks({ year, month }: CalendarMonth): (Date | null)[][] {
	const lead = (new Date(year, month, 1).getDay() + 6) % 7;
	const days = new Date(year, month + 1, 0).getDate();
	const cells: (Date | null)[] = [
		...Array.from({ length: lead }, () => null),
		...Array.from({ length: days }, (_, day) => {
			return new Date(year, month, day + 1);
		}),
	];
	while (cells.length % 7 !== 0) cells.push(null);
	return Array.from({ length: cells.length / 7 }, (_, week) =>
		cells.slice(week * 7, week * 7 + 7),
	);
}

export function meetingsByDay(
	meetings: readonly Meeting[],
): Map<string, Meeting[]> {
	return Map.groupBy(meetings, ({ at }) => dayKey(at));
}

/** A new meeting on this day: now if it is today, else in the evening. */
export function startOnDay(day: Date, now = new Date()): number {
	if (dayKey(day) === dayKey(now)) {
		return Math.floor(now.getTime() / 60_000) * 60_000;
	}
	return new Date(
		day.getFullYear(),
		day.getMonth(),
		day.getDate(),
		20,
	).getTime();
}

export function dayStart(at: number): number {
	const date = new Date(at);
	return new Date(
		date.getFullYear(),
		date.getMonth(),
		date.getDate(),
	).getTime();
}

/** The coming Saturday, or today while it is the weekend. */
export function weekendStart(now: number): number {
	const date = new Date(now);
	const day = date.getDay();
	const until = day === 0 ? 0 : 6 - day;
	return new Date(
		date.getFullYear(),
		date.getMonth(),
		date.getDate() + until,
	).getTime();
}
