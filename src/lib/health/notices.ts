import { addDays, type DueDose, startOfDay } from "./doses";
import type { HealthSettings, Medicine, WithId } from "./model";
import {
	type DoxyClock,
	doxyReminders,
	HOUR,
	onDemandRest,
	onDemandStart,
} from "./rules";

const MINUTE = 60_000;

/** iOS keeps 64 for one app, and the meets need some of them. */
export const MOST_NOTICES = 24;
/** "Again every 1 min" would use them all up for one pill. */
const MOST_AGAIN = 8;

/** What waits in iOS for one thing, without any words. */
export type Waiting = {
	/** The id of what it answers, see `GROUPS`. */
	group: string;
	kind: "dose" | "test" | "vaccine" | "low" | "step";
	/** Said as they are, for what is not a medicine. */
	words?: { title: string; body: string };
	medicine: WithId<Medicine> | null;
	pills: number;
	times: number[];
	loudLast: boolean;
	alarmAt: number | null;
	/** Not for the ones after a meet, which have a window of their own. */
	canMove: boolean;
};

export const DOXY = "doxy:";
export const BEFORE_MEET = "before:";
export const HELPER = "helper:";
export const TEST = "test:";
export const VACCINE = "vaccine:";
export const LOW = "low:";

export type PlannedMeet = {
	id: string;
	at: number;
	prep: WithId<Medicine> | null;
	helper: WithId<Medicine> | null;
};

/** Again and again until it is loud, or a few times when it never is. */
function nagging(
	at: number,
	{ alert, settings }: { alert: boolean; settings: HealthSettings },
): Pick<Waiting, "times" | "alarmAt" | "loudLast"> {
	const every = Math.max(1, settings.againMinutes) * MINUTE;
	const loudAt = at + settings.alertMinutes * MINUTE;
	const times: number[] = [];
	for (let time = at; times.length < MOST_AGAIN; time += every) {
		if (alert && time >= loudAt) break;
		times.push(time);
	}
	return alert
		? { times: [...times, loudAt], alarmAt: loudAt, loudLast: true }
		: { times, alarmAt: null, loudLast: false };
}

const once = (at: number): Pick<Waiting, "times" | "alarmAt" | "loudLast"> => ({
	...{ times: [at], alarmAt: null, loudLast: false },
});

/** In the morning, when he can call or buy something. */
const tenOClock = (day: number): number => startOfDay(day) + 10 * HOUR;

/**
 * Everything that is still to come, the soonest first. The next two doses come
 * again until he answers, those after them once, so that they reach far enough
 * for days without the app.
 */
export function waitingFor({
	daily,
	doxy,
	onDemand,
	meets,
	nextTest,
	vaccines,
	low,
	steps = [],
	settings,
	alarms,
	now,
}: {
	/** Open ones, the soonest first. */
	daily: readonly DueDose[];
	doxy: { medicine: WithId<Medicine>; clock: DoxyClock } | null;
	/** The course that runs, after the first two pills. */
	onDemand: {
		medicine: WithId<Medicine>;
		started: number;
		sex: readonly number[];
		/** Ids of what was answered. */
		done: ReadonlySet<string>;
	} | null;
	meets: readonly PlannedMeet[];
	nextTest: number | null;
	vaccines: readonly { id: string; at: number }[];
	low: readonly { medicine: WithId<Medicine>; at: number }[];
	/** Of the bottoming assistant. */
	steps?: readonly {
		group: string;
		at: number;
		loud: boolean;
		words: { title: string; body: string };
	}[];
	settings: HealthSettings;
	/** Whether iOS lets the app ring, else the last one is only loud. */
	alarms: boolean;
	now: number;
}): Waiting[] {
	const found: Waiting[] = [];
	const wants = (medicine: Medicine) => settings.alert && medicine.alert;

	const upcoming = daily.filter(
		({ at }) => at + (settings.alertMinutes + 1) * MINUTE > now,
	);
	for (const [index, dose] of upcoming.entries()) {
		found.push({
			...{ group: dose.id, kind: "dose", medicine: dose.medicine },
			...{ pills: dose.pills, canMove: true },
			...(index < 2
				? nagging(dose.at, { alert: wants(dose.medicine), settings })
				: once(dose.at)),
		});
	}

	if (doxy !== null) {
		const { medicine, clock } = doxy;
		const times = doxyReminders(clock, {
			first: settings.doxyFirstHours * HOUR,
			morning: settings.doxyMorning,
			last: settings.doxyLastHours * HOUR,
		});
		const loud = wants(medicine) && times.length > 0;
		found.push({
			...{ group: `${DOXY}${clock.since}`, kind: "dose", medicine },
			...{ pills: medicine.pills, canMove: false },
			...{ times, loudLast: loud },
			alarmAt: loud ? (times.at(-1) ?? null) : null,
		});
	}

	if (onDemand !== null) {
		const { medicine, started, sex, done } = onDemand;
		for (const { from } of onDemandRest({ started, sex })) {
			const group = `${medicine.id}@${from}`;
			if (done.has(group)) continue;
			found.push({
				...{ group, kind: "dose", medicine, pills: 1 },
				canMove: false,
				...nagging(from, { alert: wants(medicine), settings }),
			});
		}
	}

	for (const { id, at, prep, helper } of meets) {
		if (prep !== null && onDemand === null) {
			const { from, to } = onDemandStart(at);
			const last = to - HOUR / 2;
			found.push({
				...{ group: `${BEFORE_MEET}${id}`, kind: "dose" },
				...{ medicine: prep, pills: 2, canMove: false },
				times: [...new Set([from, at - 6 * HOUR, last])].sort(
					(a, b) => a - b,
				),
				loudLast: wants(prep),
				alarmAt: wants(prep) ? last : null,
			});
		}
		if (helper !== null)
			found.push({
				...{ group: `${HELPER}${id}`, kind: "dose" },
				...{ medicine: helper, pills: helper.pills, canMove: false },
				...once(at - settings.helperHours * HOUR),
			});
	}

	const plain = (group: string, kind: Waiting["kind"], times: number[]) => ({
		...{ group, kind, times, medicine: null, pills: 0 },
		...{ loudLast: false, alarmAt: null, canMove: false },
	});
	if (nextTest !== null)
		found.push(
			plain(`${TEST}${nextTest}`, "test", [
				tenOClock(addDays(nextTest, -settings.testRemindDays)),
				tenOClock(nextTest),
			]),
		);
	for (const { id, at } of vaccines)
		found.push(plain(`${VACCINE}${id}`, "vaccine", [tenOClock(at)]));
	for (const { medicine, at } of low)
		found.push({
			...plain(`${LOW}${medicine.id}`, "low", [tenOClock(at)]),
			medicine,
		});

	for (const { group, at, loud, words } of steps)
		found.push({
			...{ ...plain(group, "step", [at]), loudLast: loud },
			words,
		});

	return within(
		found.map((one) => ({
			...one,
			alarmAt:
				alarms && one.alarmAt !== null && one.alarmAt > now
					? one.alarmAt
					: null,
			// The alarm takes the place of the loud one.
			times: (alarms && one.alarmAt !== null
				? one.times.filter((time) => time !== one.alarmAt)
				: one.times
			).filter((time) => time > now),
			loudLast: one.loudLast && !(alarms && one.alarmAt !== null),
		})),
	);
}

/**
 * All of the next one, then the first one of each other, then the rest. What
 * does not fit is set the next time the app is open or a button is tapped.
 */
function within(all: readonly Waiting[]): Waiting[] {
	const isLeft = ({ times, alarmAt }: Waiting) =>
		times.length > 0 || alarmAt !== null;
	const begins = ({ times, alarmAt }: Waiting) => times[0] ?? alarmAt ?? 0;
	const sorted = all.filter(isLeft).sort((a, b) => begins(a) - begins(b));
	const counts = sorted.map(() => 0);
	let room = MOST_NOTICES;
	const give = (index: number, most: number) => {
		const wanted = Math.min(most, sorted[index]!.times.length);
		const more = Math.min(room, wanted - counts[index]!);
		counts[index]! += more;
		room -= more;
	};
	if (sorted.length > 0) give(0, Infinity);
	for (const index of sorted.keys()) if (index > 0) give(index, 1);
	for (const index of sorted.keys()) if (index > 0) give(index, Infinity);
	return sorted
		.map((one, index) => ({
			...one,
			times: one.times.slice(0, counts[index]),
			loudLast: one.loudLast && counts[index] === one.times.length,
		}))
		.filter(isLeft);
}
