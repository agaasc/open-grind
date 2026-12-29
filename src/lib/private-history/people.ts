import { fold } from "#lib/search/match.ts";
import {
	averageStars,
	type Meeting,
	type Person,
	relations,
	verdicts,
} from "./model";

export type PersonRow = {
	person: Person;
	meetings: number;
	last: number | null;
	/** The last meeting, a hi as well. */
	latest: Meeting | null;
	stars: number | null;
};

const byPersonOf = (meetings: readonly Meeting[]): Map<string, Meeting[]> => {
	const byPerson = new Map<string, Meeting[]>();
	for (const meeting of meetings) {
		for (const id of meeting.people) {
			const known = byPerson.get(id);
			if (known === undefined) byPerson.set(id, [meeting]);
			else known.push(meeting);
		}
	}
	return byPerson;
};

/** Everyone in the history, the last met first, those never met at the end. */
export function peopleRows({
	people,
	meetings,
	query,
	archived,
	nameOf = ({ name }) => name,
}: {
	people: readonly Person[];
	/** Newest first. */
	meetings: readonly Meeting[];
	query: string;
	archived: boolean;
	/** What he is called on the screen. */
	nameOf?: (person: Person) => string;
}): PersonRow[] {
	const byPerson = byPersonOf(meetings);
	const needle = fold(query.trim());
	const rows: PersonRow[] = [];
	for (const person of people) {
		const own = byPerson.get(person.id) ?? [];
		// Someone of whom all was taken back again left nothing to list.
		const listed = own.length > 0 || isNoted(person) || isKept(person);
		if (!listed || person.archived !== archived) continue;
		if (
			needle !== "" &&
			!mentions({ person, meetings: own, needle, nameOf })
		) {
			continue;
		}
		rows.push({
			person,
			meetings: own.length,
			last: own[0]?.at ?? null,
			latest: own[0] ?? null,
			stars: averageStars(own),
		});
	}
	return rows.sort(
		(a, b) =>
			(b.last ?? 0) - (a.last ?? 0) ||
			b.person.createdAt - a.person.createdAt,
	);
}

export const metFilters = [
	"all",
	...verdicts,
	"date",
	"sex",
	"hi",
	...relations,
	"noProfile",
] as const;
export type MetFilter = (typeof metFilters)[number];

/** Those he met, said hi to, or who are someone to him. */
export function metRows({
	filter,
	hasMet,
	isLeftOut,
	...of
}: Parameters<typeof peopleRows>[0] & {
	filter: MetFilter;
	hasMet: (person: Person) => boolean;
	isLeftOut: (person: Person) => boolean;
}): PersonRow[] {
	const kinds =
		filter === "date" || filter === "sex" || filter === "hi"
			? new Set(
					of.meetings
						.filter(({ what }) => what.includes(filter))
						.flatMap(({ people }) => people),
				)
			: null;
	return peopleRows(of).filter(({ person, meetings }) => {
		if (isLeftOut(person)) return false;
		if (
			meetings === 0 &&
			person.relation === null &&
			!hasMet(person) &&
			// Someone typed in by hand has to be somewhere.
			(person.profileId !== null ||
				person.step !== null ||
				person.no !== null)
		)
			return false;
		if (kinds !== null) return kinds.has(person.id);
		return (
			filter === "all" ||
			(filter === "noProfile" && person.profileId === null) ||
			person.verdict === filter ||
			person.relation === filter
		);
	});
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
	nameOf = ({ name }) => name,
}: {
	people: readonly Person[];
	meetings: readonly Meeting[];
	profile: { profileId: number; name: string | null };
	query: string;
	nameOf?: (person: Person) => string;
}): PersonRow[] {
	const name = fold(profile.name?.trim() ?? "");
	const rank = ({ person }: PersonRow) =>
		(name !== "" &&
		[person.name, nameOf(person)].some((one) => fold(one.trim()) === name)
			? 0
			: 2) + (person.profileId === null ? 0 : 1);
	const others = people.filter(
		({ profileId }) => profileId !== profile.profileId,
	);
	return [false, true]
		.flatMap((archived) =>
			peopleRows({
				...{ people: others, meetings, query, archived },
				nameOf,
			}),
		)
		.sort((a, b) => rank(a) - rank(b) || (b.last ?? 0) - (a.last ?? 0));
}

export const isNoted = (person: Person): boolean =>
	person.met ||
	[person.step, person.verdict, person.no, person.relation].some(
		(noted) => noted !== null,
	);

/** Typed in by hand, so nothing but deleting him may hide him. */
const isKept = ({ profileId, note, phone, address, tastes }: Person): boolean =>
	profileId === null ||
	Object.keys(tastes).length > 0 ||
	[note, phone, address].some((text) => text !== "");

function mentions({
	person,
	meetings,
	needle,
	nameOf,
}: {
	person: Person;
	meetings: readonly Meeting[];
	needle: string;
	nameOf: (person: Person) => string;
}): boolean {
	const texts = [
		person.name,
		nameOf(person),
		person.note,
		person.phone,
		person.address,
		...Object.keys(person.tastes),
		...meetings.flatMap(({ note, place, address, did }) => [
			...[note, place, address],
			...did,
		]),
	];
	return texts.some((text) => fold(text).includes(needle));
}
