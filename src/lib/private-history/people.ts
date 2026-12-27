import { fold } from "#lib/search/match.ts";
import {
	averageStars,
	type Meeting,
	type Person,
	type PersonStatus,
	type Relation,
} from "./model";

export type PersonRow = {
	person: Person;
	meetings: number;
	last: number | null;
	stars: number | null;
};

export type PeopleFilter =
	| "all"
	| "linked"
	| "noProfile"
	| PersonStatus
	| Relation;

/** Everyone in the history, the last met first, those never met at the end. */
export function peopleRows({
	people,
	meetings,
	filter,
	query,
	archived,
	isGone = () => false,
}: {
	people: readonly Person[];
	/** Newest first. */
	meetings: readonly Meeting[];
	filter: PeopleFilter;
	query: string;
	archived: boolean;
	/** Whether Grindr shows this profile no longer. */
	isGone?: (profileId: number) => boolean;
}): PersonRow[] {
	const byPerson = new Map<string, Meeting[]>();
	for (const meeting of meetings) {
		for (const id of meeting.people) {
			const known = byPerson.get(id);
			if (known === undefined) byPerson.set(id, [meeting]);
			else known.push(meeting);
		}
	}
	const needle = fold(query.trim());
	const rows: PersonRow[] = [];
	for (const person of people) {
		const own = byPerson.get(person.id) ?? [];
		// Someone whose status was taken off again left nothing to list.
		const listed =
			own.length > 0 ||
			person.status !== null ||
			person.relation !== null ||
			isKept(person);
		if (!listed || person.archived !== archived) continue;
		if (filter === "noProfile" && person.profileId !== null) continue;
		if (
			filter === "linked" &&
			(person.profileId === null || isGone(person.profileId))
		)
			continue;
		if (
			filter !== "all" &&
			filter !== "linked" &&
			filter !== "noProfile" &&
			person.status !== filter &&
			person.relation !== filter
		)
			continue;
		if (needle !== "" && !mentions({ person, meetings: own, needle })) {
			continue;
		}
		rows.push({
			person,
			meetings: own.length,
			last: own[0]?.at ?? null,
			stars: averageStars(own),
		});
	}
	return rows.sort(
		(a, b) =>
			(b.last ?? 0) - (a.last ?? 0) ||
			b.person.createdAt - a.person.createdAt,
	);
}

/**
 * Who from the journal may be behind a profile: the same name first, then
 * those without a profile, then the last met.
 */
export function peopleToLink({
	people,
	meetings,
	profile,
	query,
}: {
	people: readonly Person[];
	meetings: readonly Meeting[];
	profile: { profileId: number; name: string | null };
	query: string;
}): PersonRow[] {
	const name = fold(profile.name?.trim() ?? "");
	const rank = ({ person }: PersonRow) =>
		(name !== "" && fold(person.name.trim()) === name ? 0 : 2) +
		(person.profileId === null ? 0 : 1);
	const others = people.filter(
		({ profileId }) => profileId !== profile.profileId,
	);
	return [false, true]
		.flatMap((archived) =>
			peopleRows({
				...{ people: others, meetings, filter: "all", query, archived },
			}),
		)
		.sort((a, b) => rank(a) - rank(b) || (b.last ?? 0) - (a.last ?? 0));
}

/** Typed in by hand, so nothing but deleting him may hide him. */
const isKept = ({ profileId, note, phone, address, tastes }: Person): boolean =>
	profileId === null ||
	Object.keys(tastes).length > 0 ||
	[note, phone, address].some((text) => text !== "");

function mentions({
	person,
	meetings,
	needle,
}: {
	person: Person;
	meetings: readonly Meeting[];
	needle: string;
}): boolean {
	const texts = [
		person.name,
		person.note,
		person.phone,
		person.address,
		...Object.keys(person.tastes),
		...meetings.flatMap(({ note, place, address, did }) => [
			...[note, place, address],
			...[...did.me, ...did.him, ...did.both],
		]),
	];
	return texts.some((text) => fold(text).includes(needle));
}
