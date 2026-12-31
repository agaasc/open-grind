import z from "zod";

import { type CachedChat, faceId } from "#lib/chat-cache/model.ts";
import type { SharedPhoto } from "#lib/archive/native.ts";
import {
	type Contact,
	forKeeping,
	type SavedProfile,
	savedProfileSchema,
	thumbId,
} from "#lib/saved-profiles/model.ts";
import type { Profile } from "#lib/model/users/profiles.ts";
import { deepEqual } from "#lib/util/deep-equal.ts";

/** The same number as in `archive/people.rs`. */
export const PARTS = 32;
const DAY_MS = 24 * 60 * 60_000;
/** Longer than anyone nobody cares about stays on a device. */
const FORGET_AFTER_MS = 120 * DAY_MS;

export type People = Map<number, SavedProfile>;

export function readPart(text: string): SavedProfile[] {
	try {
		return z
			.array(z.unknown())
			.parse(JSON.parse(text))
			.flatMap((one) => savedProfileSchema.safeParse(one).data ?? []);
	} catch {
		return [];
	}
}

/** Everyone in the part he always belongs to, the lowest number first. */
export function writeParts(people: People): string[] {
	const parts: SavedProfile[][] = Array.from({ length: PARTS }, () => []);
	for (const profile of people.values())
		parts[profile.id % PARTS]!.push(profile);
	return parts.map((part) =>
		JSON.stringify(part.toSorted((a, b) => a.id - b.id)),
	);
}

const NOTHING: Contact = {
	...{ account: null, wroteAt: null, talkedAt: null },
	...{ metres: null, metresAt: null },
};

const later = (a: number | null, b: number | null) =>
	a === null ? b : b === null ? a : Math.max(a, b);

export function mergeContacts(
	a: Contact | null | undefined,
	b: Contact | null | undefined,
): Contact | null {
	if (!a || !b) return a ?? b ?? null;
	const near = (a.metresAt ?? 0) >= (b.metresAt ?? 0) ? a : b;
	const [recent, older] =
		(a.wroteAt ?? 0) >= (b.wroteAt ?? 0) ? [a, b] : [b, a];
	return {
		account: recent.account ?? older.account,
		wroteAt: later(a.wroteAt, b.wroteAt),
		talkedAt: later(a.talkedAt, b.talkedAt),
		...{ metres: near.metres, metresAt: near.metresAt },
	};
}

/** Two devices may both share whom they know: for each the later look counts. */
export function mergePeople({
	theirs,
	ours,
	now,
}: {
	theirs: People;
	ours: People;
	now: number;
}): People {
	const merged: People = new Map();
	for (const id of new Set([...theirs.keys(), ...ours.keys()])) {
		const [a, b] = [theirs.get(id), ours.get(id)];
		const last = !a || (b && b.seenAt >= a.seenAt) ? b! : a;
		const other = last === a ? b : a;
		const contact = mergeContacts(a?.contact, b?.contact);
		const known = new Set(
			last.photos.flatMap((hash) => [hash, thumbId(hash)]),
		);
		if (
			!ours.has(id) &&
			!last.favorite &&
			contact?.wroteAt == null &&
			now - last.seenAt > FORGET_AFTER_MS
		)
			continue;
		merged.set(id, {
			...last,
			info: last.info ?? other?.info ?? null,
			kept: [...new Set([...last.kept, ...(other?.kept ?? [])])]
				.filter((one) => known.has(one))
				.sort(),
			contact,
		});
	}
	return merged;
}

/**
 * Whom the other app has to know: favorites, those he wrote with, met or
 * opened. Who was only a tile in Browse stays on the device.
 */
export function peopleToShare({
	profiles,
	chats,
	talks,
	metres,
	pinned,
	account,
	now,
}: {
	profiles: Iterable<SavedProfile>;
	chats: readonly CachedChat[];
	talks: ReadonlyMap<number, number>;
	/** How far away those in Browse are. */
	metres: (profileId: number) => number | null;
	/** Those in the journal and in the vault. */
	pinned: ReadonlySet<number>;
	account: number | null;
	now: number;
}): People {
	const chatWith = new Map(
		chats.flatMap((chat) =>
			chat.profileId === null ? [] : [[chat.profileId, chat] as const],
		),
	);
	const contactOf = (id: number): Contact | null => {
		const chat = chatWith.get(id);
		const away = metres(id);
		if (!chat && away === null) return null;
		return {
			...NOTHING,
			...(chat && {
				account,
				wroteAt: chat.messages[0]?.at ?? chat.lastActivity,
				talkedAt: talks.get(id) ?? null,
			}),
			...(away !== null && {
				metres: Math.round(away),
				// Not each moment, or the same list is written again and again.
				metresAt: Math.floor(now / DAY_MS) * DAY_MS,
			}),
		};
	};
	const infoFrom = (chat: CachedChat | undefined) => {
		const profile = chat?.info?.profile;
		return profile === null || profile === undefined
			? null
			: (JSON.parse(
					JSON.stringify(forKeeping(profile as Profile)),
				) as unknown);
	};
	const people: People = new Map();
	for (const profile of profiles) {
		const { id, favorite, info } = profile;
		const chat = chatWith.get(id);
		if (!favorite && info === null && !chat && !pinned.has(id)) continue;
		people.set(id, {
			...profile,
			info: info ?? infoFrom(chat),
			contact: contactOf(id),
		});
	}
	for (const [id, chat] of chatWith) {
		if (people.has(id)) continue;
		const photo = chat.face ?? chat.photo;
		people.set(id, {
			...{ kind: "profile", id, name: chat.name || null, age: null },
			...{ photos: photo === null ? [] : [photo], kept: [] },
			info: infoFrom(chat),
			...{ favorite: false, seenAt: chat.lastActivity },
			gone:
				chat.info?.profile === null
					? { at: chat.info.at, blocked: false }
					: null,
			...{ blockedAt: null, contact: contactOf(id) },
		});
	}
	return people;
}

/** One small photo of everyone, and all of those who matter most. */
export function photosToShare({
	people,
	chats,
	pinned,
	account,
}: {
	people: People;
	chats: readonly CachedChat[];
	pinned: ReadonlySet<number>;
	account: number | null;
}): SharedPhoto[] {
	const faces = new Map(
		chats.flatMap(({ profileId, face }) =>
			profileId === null || face === undefined
				? []
				: [[profileId, face] as const],
		),
	);
	return [...people.values()].flatMap(({ id, photos, kept, favorite }) => {
		const [first] = photos;
		if (first === undefined) return [];
		const small = thumbId(first);
		const face = faces.get(id);
		const inChat = face === first && account !== null;
		const all = favorite || pinned.has(id);
		return [
			...(kept.includes(small) || inChat
				? [
						{
							id: small,
							chat: inChat
								? ([account, faceId(first)] as [number, string])
								: null,
						},
					]
				: []),
			...(all ? photos : [first])
				.filter((hash) => kept.includes(hash))
				.map((hash) => ({ id: hash, chat: null })),
		];
	});
}

/** The list as it goes there: it tells only of photos that are there too. */
export function withPhotos(people: People, there: ReadonlySet<string>): People {
	return new Map(
		[...people].map(([id, profile]) => {
			const kept = profile.photos
				.flatMap((hash) => [hash, thumbId(hash)])
				.filter((one) => there.has(one))
				.sort();
			return [
				id,
				deepEqual(kept, profile.kept) ? profile : { ...profile, kept },
			];
		}),
	);
}
