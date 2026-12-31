import type { Plan, RemindTime } from "#lib/private-history/model.ts";
import type { MeetingDraft } from "#lib/private-history/private-history-state.svelte.ts";
import { BAREBACK, CONDOMS, wishOfTag } from "#lib/private-history/words.ts";
import {
	dayStart,
	dayKey,
	startOnDay,
	weekendStart,
} from "#lib/private-history/calendar.ts";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** Before that he is hardly back, and the meet still counts as planned. */
const MEET_TAKES_MS = 2 * HOUR;
/** A night goes on until the next morning. */
const NIGHT_ENDS_MS = 5 * HOUR;
/** Asked on the phone a bit later, when he may be on his way home. */
const ASK_AFTER_MS = 3 * HOUR;
const MORNING_HOUR = 9;
const NOON = 12;
export const TOO_CLOSE_MS = 2 * HOUR;

type When = Pick<Plan, "at" | "time"> & { until?: number | null };

const daysAfter = (at: number, days: number): number => {
	const date = new Date(at);
	return new Date(
		date.getFullYear(),
		date.getMonth(),
		date.getDate() + days,
	).getTime();
};
const hourOf = (at: number, hour: number): number => {
	const date = new Date(at);
	return new Date(
		date.getFullYear(),
		date.getMonth(),
		date.getDate(),
		hour,
	).getTime();
};

/** From when on it is asked what became of it. Null when that has no time. */
export function overAt({ at, time, until }: When): number | null {
	if (at === null) return null;
	if (typeof until === "number") return until;
	switch (time) {
		case "time":
			return at + MEET_TAKES_MS;
		case "day":
			return daysAfter(at, 1) + NIGHT_ENDS_MS;
		case "weekend":
			return daysAfter(at, 2) + NIGHT_ENDS_MS;
		case "open":
			return null;
	}
}

const isWaiting = ({ outcome }: Plan) => outcome === null;

/** The soonest first, and those without a day after them. */
export const upcoming = (plans: readonly Plan[], now: number): Plan[] =>
	plans
		.filter((plan) => isWaiting(plan) && (overAt(plan) ?? Infinity) > now)
		.sort(
			(a, b) =>
				(a.at ?? Infinity) - (b.at ?? Infinity) ||
				a.createdAt - b.createdAt,
		);

/** Those of which nobody said yet what became of them, the last first. */
export const toAsk = (plans: readonly Plan[], now: number): Plan[] =>
	plans
		.filter((plan) => isWaiting(plan) && (overAt(plan) ?? Infinity) <= now)
		.sort((a, b) => (b.at ?? 0) - (a.at ?? 0));

/** Another plan less than two hours away from this time. */
export function tooClose({
	plans,
	id,
	at,
	time,
}: {
	plans: readonly Plan[];
	/** Itself, when it was planned before. */
	id: string | null;
} & When): Plan | null {
	if (at === null || time !== "time") return null;
	return (
		plans.find(
			(plan) =>
				plan.id !== id &&
				isWaiting(plan) &&
				plan.time === "time" &&
				plan.at !== null &&
				Math.abs(plan.at - at) < TOO_CLOSE_MS,
		) ?? null
	);
}

/** How often he cancelled or did not show up. */
export const letDowns = (plans: readonly Plan[], personId: string): number =>
	plans.filter(
		({ outcome, people }) =>
			(outcome === "heCancelled" || outcome === "noShow") &&
			people.includes(personId),
	).length;

/** When the phone reminds him, or null when it does not. */
export function remindAt(
	plan: Pick<Plan, "at" | "time" | "remind" | "remindBefore">,
	{ remind, before }: { remind: boolean; before: RemindTime },
): number | null {
	if (!plan.remind || !remind || plan.at === null || plan.time === "open")
		return null;
	const morning = hourOf(plan.at, MORNING_HOUR);
	if (plan.time !== "time") return morning;
	const chosen = plan.remindBefore ?? before;
	if (chosen !== "morning") return plan.at - Number(chosen) * MINUTE;
	return morning < plan.at ? morning : plan.at - HOUR;
}

/** When the phone asks whether they met. */
export function askAt({ at, time, until }: When): number | null {
	if (typeof until === "number") return until + ASK_AFTER_MS;
	if (at === null || time === "open") return null;
	if (time === "time") return at + ASK_AFTER_MS;
	return hourOf(daysAfter(at, time === "day" ? 1 : 2), NOON);
}

export type WhenChoice = "now" | "tonight" | "tomorrow" | "weekend" | "day";

/** What a choice means today. The time that was set is kept. */
export function whenFor(
	choice: WhenChoice,
	{
		now,
		minutes,
		day,
	}: { now: number; minutes: number | null; day?: number },
): { at: number; time: "time" | "day" | "weekend" } {
	if (choice === "now")
		return { at: Math.ceil(now / (5 * MINUTE)) * 5 * MINUTE, time: "time" };
	if (choice === "weekend") return { at: weekendStart(now), time: "weekend" };
	const start =
		choice === "day" && day !== undefined
			? dayStart(day)
			: daysAfter(now, choice === "tomorrow" ? 1 : 0);
	return minutes === null
		? { at: start, time: "day" }
		: { at: atMinutes(start, minutes), time: "time" };
}

/** By the clock, so that it holds on the days when that changes. */
export function atMinutes(day: number, minutes: number): number {
	const date = new Date(day);
	return new Date(
		date.getFullYear(),
		date.getMonth(),
		date.getDate(),
		Math.floor(minutes / 60),
		minutes % 60,
	).getTime();
}
export const minutesOf = (at: number): number => {
	const date = new Date(at);
	return date.getHours() * 60 + date.getMinutes();
};

export function choiceOf({ at, time }: When, now: number): WhenChoice | null {
	if (at === null || time === "open") return null;
	if (time === "weekend") return "weekend";
	if (dayKey(at) === dayKey(now)) return "tonight";
	return dayKey(at) === dayKey(now + DAY) ? "tomorrow" : "day";
}

/** How a meet begins to be logged that was planned like this. */
export function meetOf({
	people,
	unknownPeople,
	at,
	place,
	address,
	agreed,
	time,
}: Pick<
	Plan,
	"people" | "unknownPeople" | "at" | "place" | "address" | "agreed" | "time"
>): Partial<MeetingDraft> {
	const isWay = (tag: string, way: string) => wishOfTag(tag) === way;
	const bare = agreed.some((tag) => isWay(tag, BAREBACK));
	const safe = agreed.some((tag) => isWay(tag, CONDOMS));
	return {
		...{ people, unknownPeople, place, address },
		...(at === null
			? {}
			: { at: time === "time" ? at : startOnDay(new Date(at)) }),
		...(bare === safe ? {} : { protection: bare ? "none" : "condom" }),
		did: agreed.filter(
			(tag) => !isWay(tag, BAREBACK) && !isWay(tag, CONDOMS),
		),
	};
}
