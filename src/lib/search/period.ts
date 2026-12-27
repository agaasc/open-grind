/** Whole days on this device, as a date field writes them: 2026-12-26. */
export type Period = { from: string | null; to: string | null };

function startOf(day: string, daysLater = 0): number {
	const [year = 0, month = 1, date = 1] = day.split("-").map(Number);
	return new Date(year, month - 1, date + daysLater).getTime();
}

export function dayOf(at: number | Date): string {
	const date = new Date(at);
	const two = (value: number) => String(value).padStart(2, "0");
	return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

export function dayAsDate(day: string): Date {
	return new Date(startOf(day));
}

/** The last day counts until midnight. */
export function isWithin(at: number, { from, to }: Period): boolean {
	if (from !== null && at < startOf(from)) return false;
	return to === null || at < startOf(to, 1);
}

/** Days typed the wrong way round still mean the days between them. */
export function orderedPeriod({ from, to }: Period): Period | null {
	if (from === null && to === null) return null;
	if (from !== null && to !== null && from > to)
		return { from: to, to: from };
	return { from, to };
}

/** The last so many days, today included. */
export function lastDays(days: number, now = new Date()): Period {
	const from = new Date(now);
	from.setDate(from.getDate() - days + 1);
	return { from: dayOf(from), to: dayOf(now) };
}
