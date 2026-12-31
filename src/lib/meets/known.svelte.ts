import { chatCache } from "#lib/chat-cache/chat-cache.svelte.ts";
import { type CachedChat, profileOf } from "#lib/chat-cache/model.ts";
import { givenTo } from "#lib/details/details.svelte.ts";
import type { Profile } from "#lib/model/users/profiles.ts";
import { infoOf, type SavedProfile } from "#lib/saved-profiles/model.ts";
import { savedProfiles } from "#lib/saved-profiles/saved-profiles.svelte.ts";

/** Reading a whole profile takes a while, and many are asked for at once. */
const read = new WeakMap<SavedProfile | CachedChat, Partial<Profile>>();

function readOnce<From extends SavedProfile | CachedChat>(
	from: From | null | undefined,
	parse: (from: From) => unknown,
): Partial<Profile> {
	if (from === null || from === undefined) return {};
	const known = read.get(from);
	if (known !== undefined) return known;
	const profile = (parse(from) ?? {}) as Partial<Profile>;
	read.set(from, profile);
	return profile;
}

const chats = $derived(
	new Map(
		(chatCache()?.chats ?? []).flatMap((chat) =>
			chat.profileId === null ? [] : [[chat.profileId, chat] as const],
		),
	),
);

/** His profile as it was seen last, and what was noted about him on top. */
export function knownProfile(profileId: number | null): Partial<Profile> {
	if (profileId === null) return {};
	const { picture: _, ...given } = givenTo(profileId);
	void _;
	return {
		...readOnce(chats.get(profileId), profileOf),
		...readOnce(savedProfiles.of(profileId), infoOf),
		...given,
	};
}
