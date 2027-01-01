import {
	type Meeting,
	meetingSchema,
	type Person,
	personSchema,
	type PrivateSettings,
} from "#lib/private-history/model.ts";
import {
	HIS_PLACE,
	meaningOf,
	THEIR_PLACE_BEFORE,
} from "#lib/private-history/words.ts";
import type { Hookbook } from "./model";

/** The same every time, so that a second import finds the first. */
const idOf = (id: string) => `hb-${id}`;

const same = (a: string, b: string) => meaningOf(a) === meaningOf(b);

/** Hookbook calls his place that of a partner. */
const placeOf = (place: string) =>
	same(place, THEIR_PLACE_BEFORE) ? HIS_PLACE : place;

/** The way he already writes it, if he has it. */
function known(names: readonly string[], name: string): string {
	return names.find((one) => same(one, name)) ?? name;
}

function withNew(names: readonly string[], added: readonly string[]): string[] {
	const all = [...names];
	for (const name of added) {
		if (name !== "" && !all.some((one) => same(one, name))) all.push(name);
	}
	return all;
}

/** Tags and places of Hookbook beside his own. */
export function settingsWith(
	settings: PrivateSettings,
	{ tagGroups, activities }: Hookbook,
): Pick<PrivateSettings, "tagGroups" | "places"> {
	const everyTag = settings.tagGroups.flatMap(({ tags }) => tags);
	const groups = settings.tagGroups.map((group) => ({ ...group }));
	for (const { name, tags } of tagGroups) {
		const added = tags.filter(
			(tag) => !everyTag.some((one) => same(one, tag)),
		);
		if (added.length === 0) continue;
		const group = groups.find((one) => same(one.name, name));
		if (group) group.tags = withNew(group.tags, added);
		else groups.push({ name, tags: added });
	}
	return {
		tagGroups: groups,
		places: withNew(
			settings.places,
			activities.map(({ place }) => placeOf(place)),
		),
	};
}

/** Numbers are written in many ways, but they end the same. */
const ending = (phone: string) => phone.replace(/\D/g, "").slice(-8);

/** Who has the same phone number in the notes of his favorites. */
export function linksByPhone(
	{ partners }: Hookbook,
	notes: readonly { id: number; phone: string }[],
): Map<string, number> {
	const byEnding = new Map<string, number | null>();
	for (const { id, phone } of notes) {
		const key = ending(phone);
		if (key.length < 7) continue;
		// Two people with one number: then nobody can say who it is.
		byEnding.set(key, byEnding.has(key) ? null : id);
	}
	return new Map(
		partners.flatMap(({ id, phone }) => {
			const profileId = byEnding.get(ending(phone));
			return profileId ? [[id, profileId] as const] : [];
		}),
	);
}

export function convert({
	hookbook: { partners, activities },
	settings,
	links,
	now,
}: {
	hookbook: Hookbook;
	settings: Pick<PrivateSettings, "tagGroups" | "places">;
	links: ReadonlyMap<string, number>;
	now: number;
}): {
	people: Person[];
	meetings: Meeting[];
	media: { personId: string; mediaId: string; asset: string }[];
} {
	const tags = settings.tagGroups.flatMap((group) => group.tags);
	const firstMet = new Map<string, number>();
	for (const { partners: there, at } of activities) {
		for (const id of there) {
			firstMet.set(id, Math.min(at, firstMet.get(id) ?? at));
		}
	}
	const people = partners.map((partner) => {
		const met = firstMet.get(partner.id) ?? null;
		return personSchema.parse({
			kind: "person",
			id: idOf(partner.id),
			profileId: links.get(partner.id) ?? null,
			name: partner.name,
			met: met !== null,
			metAt: met,
			note: partner.note,
			phone: partner.phone,
			address: partner.address,
			archived: partner.archived,
			createdAt: partner.addedAt ?? met ?? now,
			updatedAt: now,
		});
	});
	const meetings = activities.map((activity) =>
		meetingSchema.parse({
			kind: "meeting",
			id: idOf(activity.id),
			at: activity.at,
			people: activity.partners.map(idOf),
			unknownPeople: activity.unknownPartners,
			protection: activity.protection,
			stars: activity.stars,
			// Hookbook does not know who did what.
			did: activity.tags.map((tag) => known(tags, tag)),
			place: known(settings.places, placeOf(activity.place)),
			address: activity.address,
			note: activity.note,
			createdAt: activity.at,
			updatedAt: now,
		}),
	);
	const media = partners.flatMap(({ id, assets }) =>
		assets.map((asset) => ({
			personId: idOf(id),
			mediaId: idOf(asset.split("/").pop()!.toLowerCase()),
			asset,
		})),
	);
	return { people, meetings, media };
}
