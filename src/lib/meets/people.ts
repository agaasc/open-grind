import type { Meeting, No, Person, Step } from "#lib/private-history/model.ts";
import { isMeet } from "#lib/private-history/model.ts";
import type { SavedProfile } from "#lib/saved-profiles/model.ts";
import { countMeets, type Stay, stayOf, timesSex } from "./stays";

const DAY = 24 * 60 * 60_000;
const WEEK = 7 * DAY;

/** Where someone was seen last. */
export type Presence = { onlineUntil: number | null; metres: number | null };

export type Prospect = {
	key: string;
	person: Person | null;
	profileId: number | null;
	step: Step;
	at: number;
};

/** Whom he does not know from the journal counts while the talk is recent. */
export const TALK_COUNTS_MS = 30 * DAY;

/**
 * Everyone he may want to meet. Talking comes from the chats by itself, but
 * what he noted himself goes further than that.
 */
export function prospectsOf({
	people,
	hasMet,
	isPlanned = () => false,
	talks,
	now,
}: {
	people: readonly Person[];
	hasMet: (person: Person) => boolean;
	/** They stand above the prospects already. */
	isPlanned?: (person: Person) => boolean;
	/** When he last talked with each profile. */
	talks: ReadonlyMap<number, number>;
	now: number;
}): Prospect[] {
	const found: Prospect[] = [];
	const known = new Set<number>();
	const talkWith = (profileId: number | null) => {
		const at = profileId === null ? undefined : talks.get(profileId);
		return at !== undefined && now - at < TALK_COUNTS_MS ? at : null;
	};
	for (const person of people) {
		const { profileId } = person;
		if (profileId !== null) known.add(profileId);
		if (person.no !== null || person.archived || isPlanned(person))
			continue;
		const talk = talkWith(profileId);
		// Whom he met, or who is someone to him, is one only if he says so.
		if (
			person.step === null &&
			(talk === null || person.relation !== null || hasMet(person))
		)
			continue;
		found.push({
			...{ key: person.id, person, profileId },
			step:
				person.step === "both"
					? "both"
					: talk === null && person.step !== null
						? person.step
						: "talking",
			at: Math.max(talk ?? 0, person.stepAt ?? 0),
		});
	}
	for (const profileId of talks.keys()) {
		const at = talkWith(profileId);
		if (at === null || known.has(profileId)) continue;
		found.push({
			...{ key: String(profileId), person: null, profileId },
			...{ step: "talking", at },
		});
	}
	return found.sort((a, b) => b.at - a.at);
}

export type BlockedPerson = {
	profileId: number;
	person: Person | null;
	by: "us" | "them";
	at: number | null;
	/** His page can still be shown from here. */
	kept: boolean;
};

/** Those whose page is still here come first. */
export function blockedPeople({
	people,
	blocks,
	saved,
}: {
	people: readonly Person[];
	/** Whom he blocked, with any account. */
	blocks: readonly number[];
	saved: readonly SavedProfile[];
}): BlockedPerson[] {
	const byProfile = new Map(
		people.flatMap((person) =>
			person.profileId === null ? [] : [[person.profileId, person]],
		),
	);
	const found = new Map<number, BlockedPerson>();
	const add = (one: Omit<BlockedPerson, "person">) => {
		const person = byProfile.get(one.profileId) ?? null;
		found.set(one.profileId, { ...one, person });
	};
	for (const { id: profileId, gone, blockedAt } of saved) {
		if (blockedAt !== null)
			add({ profileId, by: "us", at: blockedAt, kept: true });
		else if (gone?.blocked === true)
			add({ profileId, by: "them", at: gone.at, kept: true });
	}
	const kept = new Set(saved.map(({ id }) => id));
	for (const profileId of blocks)
		if (!found.has(profileId))
			add({
				...{ profileId, by: "us", at: null },
				kept: kept.has(profileId),
			});
	return [...found.values()].sort(
		(a, b) => Number(b.kept) - Number(a.kept) || (b.at ?? 0) - (a.at ?? 0),
	);
}

export type LastMeet = {
	at: number;
	count: number;
	/** How often it was sex, once a stay makes that another number. */
	sex: number | null;
};

/** When each was last met, a hi aside. A stay is one meet. */
export function lastMeets(
	meetings: readonly Meeting[],
	stays: readonly Stay[] = [],
): Map<string, LastMeet> {
	const byPerson = new Map<string, Meeting[]>();
	for (const meeting of meetings) {
		if (!isMeet(meeting)) continue;
		for (const id of meeting.people)
			byPerson.set(id, [...(byPerson.get(id) ?? []), meeting]);
	}
	return new Map(
		[...byPerson].map(([id, own]) => [
			id,
			{
				at: Math.max(...own.map(({ at }) => at)),
				count: countMeets(own, stays),
				sex: own.some((one) => stayOf(one, stays) !== null)
					? timesSex(own)
					: null,
			},
		]),
	);
}

/** Whom he wants to see again and has not for so long, the longest first. */
export function notMetFor({
	people,
	last,
	weeks,
	planned,
	now,
}: {
	people: readonly Person[];
	last: ReadonlyMap<string, { at: number }>;
	weeks: number;
	planned: (person: Person) => boolean;
	now: number;
}): Person[] {
	const at = ({ id }: Person) => last.get(id)?.at ?? 0;
	return people
		.filter(
			(person) =>
				(person.verdict === "regular" || person.verdict === "again") &&
				person.no === null &&
				!person.archived &&
				!planned(person) &&
				last.has(person.id) &&
				now - at(person) >= weeks * WEEK,
		)
		.sort((a, b) => at(a) - at(b));
}

export function numbers({
	people,
	meetings,
	stays = [],
	now,
}: {
	people: readonly Person[];
	meetings: readonly Meeting[];
	stays?: readonly Stay[];
	now: number;
}): { month: number; people: number; regulars: number } {
	const date = new Date(now);
	const start = new Date(date.getFullYear(), date.getMonth(), 1).getTime();
	const met = meetings.filter(isMeet);
	return {
		month: countMeets(
			met.filter(({ at }) => at >= start && at <= now),
			stays,
		),
		// Those he could not name were other people all the same.
		people:
			new Set(met.flatMap((meeting) => meeting.people)).size +
			met.reduce((sum, { unknownPeople }) => sum + unknownPeople, 0),
		regulars: people.filter(({ verdict }) => verdict === "regular").length,
	};
}

export const noFilters = ["all", "me", "him", "blocked"] as const;
export type NoFilter = (typeof noFilters)[number];

export type NoRow = { person: Person; no: No };

/** The latest first, and those without a day at the end. */
export const noRows = (
	people: readonly Person[],
	isBlocked: (profileId: number | null) => boolean,
): NoRow[] =>
	people
		.flatMap((person) =>
			person.no === null || isBlocked(person.profileId)
				? []
				: [{ person, no: person.no }],
		)
		.sort((a, b) => (b.no.at ?? 0) - (a.no.at ?? 0));
