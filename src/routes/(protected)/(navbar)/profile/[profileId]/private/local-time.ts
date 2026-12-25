const two = (value: number) => String(value).padStart(2, "0");

/** The device's own time, as a date and time field wants it. */
export function toLocalInput(at: number): string {
	const date = new Date(at);
	const day = [
		String(date.getFullYear()).padStart(4, "0"),
		two(date.getMonth() + 1),
		two(date.getDate()),
	].join("-");
	return `${day}T${two(date.getHours())}:${two(date.getMinutes())}`;
}

export function fromLocalInput(text: string): number | null {
	const match = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)/.exec(text);
	if (match === null) return null;
	const [year, month, day, hours, minutes] = match.slice(1).map(Number);
	return new Date(year!, month! - 1, day, hours, minutes).getTime();
}
