const two = (value: number) => String(value).padStart(2, "0");

/** As the date field of the system wants it. */
export function toDayText(day: number | null): string {
	if (day === null) return "";
	const date = new Date(day);
	return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/** Noon, so that another time zone does not make it the day before. */
export function fromDayText(text: string): number | null {
	const [year, month, day] = text.split("-").map(Number);
	if (!year || !month || !day) return null;
	return new Date(year, month - 1, day, 12).getTime();
}

export const toTimeText = (minutes: number): string =>
	`${two(Math.floor(minutes / 60))}:${two(minutes % 60)}`;

export function fromTimeText(text: string): number | null {
	const [hour, minute] = text.split(":").map(Number);
	if (hour === undefined || minute === undefined || text === "") return null;
	return Number.isFinite(hour + minute) ? hour * 60 + minute : null;
}

export const minutesNow = (at: number): number => {
	const time = new Date(at);
	return time.getHours() * 60 + time.getMinutes();
};

export const noon = (at: number): number => new Date(at).setHours(12, 0, 0, 0);
