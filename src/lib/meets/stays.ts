import { dayKey, dayStart } from "#lib/private-history/calendar.ts";
import {
	averageStars,
	isMeet,
	type Meeting,
	type Plan,
} from "#lib/private-history/model.ts";

const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;
/** He may come earlier or leave later than was planned. */
const AROUND_MS = 3 * HOUR;

/** Several days with someone: a plan that has an end as well. */
export type Stay = Plan & { at: number; until: number };

export const isStay = (plan: Plan): plan is Stay =>
	plan.at !== null && plan.until !== null;

/** All but those that came to nothing, the last first. */
export const staysOf = (plans: readonly Plan[]): Stay[] =>
	plans
		.filter(isStay)
		.filter(({ outcome }) => outcome === null || outcome === "met")
		.sort((a, b) => b.at - a.at);

/** He is there now. */
export const isRunning = (
	{ at, until, outcome }: Pick<Stay, "at" | "until" | "outcome">,
	now: number,
): boolean => outcome === null && at <= now && now < until;

export const belongsTo = (stay: Stay, meeting: Meeting): boolean =>
	isMeet(meeting) &&
	meeting.at >= stay.at - AROUND_MS &&
	meeting.at <= stay.until + AROUND_MS &&
	meeting.people.some((id) => stay.people.includes(id));

/** What was logged in these days with him, in the order it was given. */
export const sessionsOf = (
	stay: Stay,
	meetings: readonly Meeting[],
): Meeting[] => meetings.filter((meeting) => belongsTo(stay, meeting));

export const stayOf = (meeting: Meeting, stays: readonly Stay[]): Stay | null =>
	stays.find((stay) => belongsTo(stay, meeting)) ?? null;

/** All of a stay is one meet. */
export const countMeets = (
	meetings: readonly Meeting[],
	stays: readonly Stay[],
): number =>
	new Set(
		meetings
			.filter(isMeet)
			.map((meeting) => stayOf(meeting, stays)?.id ?? meeting.id),
	).size;

export const timesSex = (meetings: readonly Meeting[]): number =>
	meetings.filter(({ what }) => what.includes("sex")).length;

/** His own word on all of it, or what the single ones come to. */
export const starsOf = (
	stay: Stay,
	sessions: readonly Meeting[],
): number | null => (stay.stars > 0 ? stay.stars : averageStars(sessions));

export type MeetRow =
	| { stay: Stay; meeting: null; sessions: Meeting[]; at: number }
	| { stay: null; meeting: Meeting; sessions: Meeting[]; at: number };

/** Single meets and stays in one list, the newest first. */
export function meetRows(
	meetings: readonly Meeting[],
	stays: readonly Stay[],
): MeetRow[] {
	const rows: MeetRow[] = [];
	const within = new Map<string, Meeting[]>();
	for (const meeting of meetings) {
		const stay = stayOf(meeting, stays);
		if (stay === null)
			rows.push({ stay, meeting, sessions: [], at: meeting.at });
		else within.set(stay.id, [...(within.get(stay.id) ?? []), meeting]);
	}
	for (const stay of stays) {
		const sessions = within.get(stay.id) ?? [];
		if (sessions.length > 0 || stay.outcome === "met")
			rows.push({ stay, meeting: null, sessions, at: stay.at });
	}
	return rows.sort((a, b) => b.at - a.at);
}

/** Every day of it, the first one first. */
export function daysOf({ at, until }: Pick<Stay, "at" | "until">): number[] {
	const days: number[] = [];
	const day = new Date(dayStart(at));
	while (day.getTime() <= until && days.length < 366) {
		days.push(day.getTime());
		day.setDate(day.getDate() + 1);
	}
	return days;
}
export const nightsOf = (stay: Pick<Stay, "at" | "until">): number =>
	daysOf(stay).length - 1;

/** Which day of it this is, from 1 on. */
export const dayNumber = (stay: Pick<Stay, "at" | "until">, now: number) =>
	Math.max(
		1,
		daysOf(stay).findIndex((day) => dayKey(day) === dayKey(now)) + 1,
	);

const LOG_HOUR = 11;
const EVENING_HOUR = 18;

/**
 * The mornings on which it asks about the night before, those left out after
 * which something was logged already.
 */
export function morningsToAsk(
	stay: Stay,
	sessions: readonly Meeting[],
): number[] {
	return daysOf(stay)
		.slice(1)
		.flatMap((day) => {
			const at = new Date(day).setHours(LOG_HOUR);
			const evening = new Date(day - DAY / 2);
			evening.setHours(EVENING_HOUR, 0, 0, 0);
			const isLogged = sessions.some(
				(one) => one.at >= evening.getTime() && one.at <= at,
			);
			return at > stay.until || isLogged ? [] : [at];
		});
}

/** When a new one begins that has no days yet: at noon, for two nights. */
export function startStay(at: number | null, now: number) {
	const start = new Date(at ?? now + DAY);
	if (at === null || at <= dayStart(at)) start.setHours(12, 0, 0, 0);
	return { at: start.getTime(), until: endAfter(start.getTime(), 2) };
}
export function endAfter(at: number, nights: number): number {
	const end = new Date(at);
	end.setDate(end.getDate() + nights);
	return end.setHours(10, 0, 0, 0);
}
