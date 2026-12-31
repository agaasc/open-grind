import { chatCache } from "#lib/chat-cache/chat-cache.svelte.ts";
import type { CachedChat } from "#lib/chat-cache/model.ts";
import { gridState } from "#lib/grid/grid-state.svelte.ts";
import { oldChats } from "#lib/old-chats/old-chats.svelte.ts";
import {
	savedFace,
	savedProfiles,
} from "#lib/saved-profiles/saved-profiles.svelte.ts";

/** Who took it away. */
export type GoneProfile = "us" | "them" | "nobody";

/** What this device knows of a profile, without asking Grindr. */
export type LinkedProfile = {
	name: string | null;
	age: number | null;
	photo: string | null;
	/** The copy of his photo here, when there is one. */
	face: string | null;
	gone: GoneProfile | null;
	/** Whether his page can still be shown from here. */
	kept: boolean;
};

/**
 * Looks up linked profiles. The chats are gone through once, so make one of
 * these for a whole list.
 */
export function linkedProfiles(): (profileId: number) => LinkedProfile {
	// eslint-disable-next-line svelte/prefer-svelte-reactivity -- built and read in one go
	const chats = new Map<number, CachedChat>();
	for (const chat of [
		...(chatCache()?.chats ?? []),
		...oldChats.accounts.flatMap((account) => account.chats),
	]) {
		const { profileId } = chat;
		if (profileId !== null && !chats.has(profileId))
			chats.set(profileId, chat);
	}
	return (profileId) => {
		const saved = savedProfiles.of(profileId);
		const chat = chats.get(profileId);
		const tile = gridState.profileById(profileId);
		const shown = tile?.type === "rendered" ? tile : null;
		return {
			name: shown?.displayName || saved?.name || chat?.name || null,
			age: saved?.age ?? null,
			photo:
				shown?.profilePhotosHashes?.[0] ??
				saved?.photos[0] ??
				chat?.photo ??
				null,
			face: saved === null ? null : savedFace(saved),
			gone: goneOf({ saved, chat }),
			kept: saved !== null,
		};
	};
}

function goneOf({
	saved,
	chat,
}: {
	saved: ReturnType<typeof savedProfiles.of>;
	chat: CachedChat | undefined;
}): GoneProfile | null {
	if (saved !== null) {
		if (saved.blockedAt !== null) return "us";
		if (saved.gone === null) return null;
		return saved.gone.blocked ? "them" : "nobody";
	}
	// The chat cache looked for him, and Grindr showed nobody.
	return chat?.info?.profile === null ? "nobody" : null;
}
