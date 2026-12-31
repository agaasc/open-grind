import { chatCache } from "#lib/chat-cache/chat-cache.svelte.ts";
import { nameFor } from "#lib/details/details.svelte.ts";
import { gridState } from "#lib/grid/grid-state.svelte.ts";
import { fold } from "#lib/search/match.ts";
import { isMyMeets } from "#lib/mymeets/here.ts";
import { savedProfiles } from "#lib/saved-profiles/saved-profiles.svelte.ts";
import type { ProfileOfPerson } from "./private-history-state.svelte";

const MOST = 20;

/** People from the chats and the grid whose name fits, chats first. */
export function knownProfiles(query: string): ProfileOfPerson[] {
	const needle = fold(query.trim());
	// eslint-disable-next-line svelte/prefer-svelte-reactivity -- built and read in one go
	const found = new Map<number, ProfileOfPerson>();
	const add = (profile: ProfileOfPerson) => {
		if (found.size >= MOST || found.has(profile.profileId)) return;
		const name = nameFor(profile.profileId, profile.name);
		const names = [name, profile.name].map((one) => fold(one ?? ""));
		if (name === null || !names.some((one) => one.includes(needle))) return;
		found.set(profile.profileId, { ...profile, name });
	};
	const chats = [...(chatCache()?.chats ?? [])].sort(
		(a, b) => b.lastActivity - a.lastActivity,
	);
	for (const { profileId, name, photo } of chats) {
		if (profileId !== null) add({ profileId, name, photo });
	}
	for (const profile of gridState.profiles) {
		if (profile.type !== "rendered") continue;
		add({
			profileId: profile.id,
			name: profile.displayName ?? null,
			photo: profile.profilePhotosHashes?.[0] ?? null,
		});
	}
	if (isMyMeets)
		for (const { id, name, photos } of savedProfiles.all.toSorted(
			(a, b) =>
				Number(b.favorite) - Number(a.favorite) || b.seenAt - a.seenAt,
		))
			add({ profileId: id, name, photo: photos[0] ?? null });
	return [...found.values()];
}
