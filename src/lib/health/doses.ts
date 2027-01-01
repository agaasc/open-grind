import type { Dose, Medicine, WithId } from "./model";
import { doseId } from "./model";
import { DAY, HOUR } from "./rules";

export type DueDose = {
	id: string;
	medicine: WithId<Medicine>;
	due: number;
	/** The same, unless he moved it to later on that day. */
	at: number;
	pills: number;
	state: "open" | "taken" | "skipped";
	takenAt: number | null;
};

/** Up to here it still counts as taken in time. */
export const LATE_AFTER = 2 * HOUR;

export const startOfDay = (at: number): number =>
	new Date(at).setHours(0, 0, 0, 0);
/** By the calendar, because a day with a clock change is not 24 hours. */
export function addDays(at: number, days: number): number {
	const day = new Date(at);
	day.setDate(day.getDate() + days);
	return day.getTime();
}
const atMinutes = (day: number, minutes: number): number =>
	new Date(day).setHours(0, minutes, 0, 0);

export const isDaily = ({ use, times }: Medicine): boolean =>
	times.length > 0 &&
	!["prepOnDemand", "doxy", "erection", "stool"].includes(use);

/** What is taken every day, for the days between, the soonest first. */
export function dailyDoses({
	medicines,
	doses,
	from,
	to,
}: {
	medicines: readonly WithId<Medicine>[];
	doses: readonly WithId<Dose>[];
	from: number;
	to: number;
}): DueDose[] {
	const known = new Map(doses.map((dose) => [dose.id, dose]));
	const found: DueDose[] = [];
	for (const medicine of medicines) {
		if (medicine.paused || !isDaily(medicine)) continue;
		for (let day = startOfDay(from); day <= to; day = addDays(day, 1)) {
			for (const minutes of medicine.times) {
				const due = atMinutes(day, minutes);
				if (due < from || due > to || due < medicine.since) continue;
				const id = doseId(medicine.id, due);
				const dose = known.get(id);
				found.push({
					...{ id, medicine, due, pills: medicine.pills },
					at: dose?.state === "moved" ? dose.at : due,
					state:
						dose?.state === "taken" || dose?.state === "skipped"
							? dose.state
							: "open",
					takenAt: dose?.state === "taken" ? dose.at : null,
				});
			}
		}
	}
	return found.sort((a, b) => a.at - b.at);
}

/** Those of today that wait, and those of yesterday evening that still do. */
export const openToday = ({
	now,
	...known
}: {
	medicines: readonly WithId<Medicine>[];
	doses: readonly WithId<Dose>[];
	now: number;
}): DueDose[] =>
	dailyDoses({
		...known,
		from: now - 12 * HOUR,
		to: addDays(startOfDay(now), 1) - 1,
	}).filter(({ state }) => state === "open");

/** Null when he does not count them. */
export function pillsLeft({
	medicine,
	doses,
}: {
	medicine: WithId<Medicine>;
	doses: readonly WithId<Dose>[];
}): number | null {
	if (medicine.left === null) return null;
	const used = doses
		.filter(
			(dose) =>
				dose.medicine === medicine.id &&
				dose.state === "taken" &&
				dose.at > medicine.leftAt,
		)
		.reduce((sum, { pills }) => sum + pills, 0);
	return Math.max(0, medicine.left - used);
}

/** Few enough to say so: by days for a daily one, else the last dose. */
export function runsLow({
	medicine,
	left,
}: {
	medicine: Medicine;
	left: number | null;
}): boolean {
	if (left === null) return false;
	if (!isDaily(medicine)) return left < 2 * medicine.pills;
	return left / (medicine.pills * medicine.times.length) <= medicine.warnDays;
}

export type DayState = "taken" | "late" | "missed" | "skipped" | "none";

/** For each day of a month, with the worst that happened on it. */
export function daysOf({
	medicine,
	doses,
	month,
	now,
}: {
	medicine: WithId<Medicine>;
	doses: readonly WithId<Dose>[];
	/** Any time in it. */
	month: number;
	now: number;
}): { day: number; state: DayState }[] {
	const first = new Date(month);
	first.setDate(1);
	first.setHours(0, 0, 0, 0);
	const next = new Date(first);
	next.setMonth(next.getMonth() + 1);
	const from = first.getTime();
	const due = dailyDoses({
		medicines: [{ ...medicine, paused: false }],
		...{ doses, from, to: next.getTime() - 1 },
	});
	const taken = doses.filter(
		(dose) => dose.medicine === medicine.id && dose.state === "taken",
	);
	const days: { day: number; state: DayState }[] = [];
	for (let day = from; day < next.getTime(); day = addDays(day, 1)) {
		const end = addDays(day, 1);
		const its = due.filter((dose) => dose.due >= day && dose.due < end);
		const between = taken.some(({ at }) => at >= day && at < end);
		days.push({
			day,
			state: isDaily(medicine)
				? worstOf(its.map((dose) => stateOf(dose, now)))
				: between
					? "taken"
					: "none",
		});
	}
	return days;
}

function stateOf({ state, at, takenAt }: DueDose, now: number): DayState {
	if (state === "skipped") return "skipped";
	if (takenAt !== null) return takenAt - at > LATE_AFTER ? "late" : "taken";
	// What he can still take is not missed yet.
	return now - at > 12 * HOUR ? "missed" : "none";
}

const worst: DayState[] = ["missed", "skipped", "late", "taken", "none"];
const worstOf = (states: readonly DayState[]): DayState =>
	worst.find((state) => states.includes(state)) ?? "none";

/** Taken of those that were due, late ones too. Null without any. */
export function regularity(
	days: readonly { state: DayState }[],
): { percent: number; taken: number; missed: number } | null {
	const taken = days.filter(({ state }) =>
		["taken", "late"].includes(state),
	).length;
	const missed = days.filter(({ state }) =>
		["missed", "skipped"].includes(state),
	).length;
	if (taken + missed === 0) return null;
	return {
		percent: Math.round((taken / (taken + missed)) * 100),
		...{ taken, missed },
	};
}

/** For the last months, the oldest first. */
export function dosesPerMonth({
	medicine,
	doses,
	now,
	months = 6,
}: {
	medicine: string;
	doses: readonly Dose[];
	now: number;
	months?: number;
}): { month: number; count: number }[] {
	return Array.from({ length: months }, (_, index) => {
		const first = new Date(now);
		first.setDate(1);
		first.setHours(0, 0, 0, 0);
		first.setMonth(first.getMonth() - (months - 1 - index));
		const end = new Date(first);
		end.setMonth(end.getMonth() + 1);
		return {
			month: first.getTime(),
			count: doses.filter(
				(dose) =>
					dose.medicine === medicine &&
					dose.state === "taken" &&
					dose.at >= first.getTime() &&
					dose.at < end.getTime(),
			).length,
		};
	});
}

/** The leaflets of the common ones allow one a day. */
export const nextErectionHelper = (
	doses: readonly Dose[],
	medicine: string,
): number | null => {
	const last = Math.max(
		...doses
			.filter(
				(dose) => dose.medicine === medicine && dose.state === "taken",
			)
			.map(({ at }) => at),
		-Infinity,
	);
	return last === -Infinity ? null : last + DAY;
};
