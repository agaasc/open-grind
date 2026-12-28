import { getProfiles } from "#lib/api/users/profiles.ts";
import { chatCache } from "#lib/chat-cache/chat-cache.svelte.ts";
import { profileOf } from "#lib/chat-cache/model.ts";
import { infoOf } from "#lib/saved-profiles/model.ts";
import { savedProfiles } from "#lib/saved-profiles/saved-profiles.svelte.ts";
import type { Owner } from "./details.svelte";

export type KnownPerson = { owner: Owner; about: string | null };

/**
 * Whoever he had something to do with: his favorites, those he chatted with and
 * those whose profile he opened. Not everyone who was ever in Browse.
 */
export async function knownPeople(
	favorites: readonly number[],
): Promise<KnownPerson[]> {
	const people = new Map<number, KnownPerson>();
	const chats = chatCache()?.chats ?? [];
	const chatted = new Set(chats.map(({ profileId }) => profileId));
	for (const chat of chats) {
		const { profileId } = chat;
		if (profileId === null) continue;
		const profile = profileOf(chat);
		people.set(profileId, {
			owner: {
				profileId,
				name: (profile?.displayName ?? chat.name) || null,
				photo: profile?.medias[0]?.mediaHash ?? null,
			},
			about: profile?.aboutMe ?? null,
		});
	}
	for (const saved of savedProfiles.all) {
		const { id, name, photos, favorite, info } = saved;
		if (!favorite && info === null && !chatted.has(id)) continue;
		const before = people.get(id);
		people.set(id, {
			owner: {
				profileId: id,
				name: (name ?? before?.owner.name) || null,
				photo: photos[0] ?? before?.owner.photo ?? null,
			},
			about: infoOf(saved)?.aboutMe ?? before?.about ?? null,
		});
	}
	// Those with a note, as Grindr has them now.
	for (const { profileId, displayName, medias } of await getProfiles([
		...favorites,
	])) {
		const before = people.get(profileId);
		people.set(profileId, {
			owner: {
				profileId,
				name: (displayName ?? before?.owner.name) || null,
				photo: medias?.[0]?.mediaHash ?? before?.owner.photo ?? null,
			},
			about: before?.about ?? null,
		});
	}
	for (const profileId of favorites)
		if (!people.has(profileId))
			people.set(profileId, {
				owner: { profileId, name: null, photo: null },
				about: null,
			});
	return [...people.values()];
}
