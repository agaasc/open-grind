import { untrack } from "svelte";

import { getBlockedUsers, onBlocked } from "#lib/api/browse/blocks.ts";
import { savedProfiles } from "#lib/saved-profiles/saved-profiles.svelte.ts";
import type { ProfileOfPerson } from "./private-history-state.svelte";
import { privateHistory } from "./private-history.svelte";

function profileOf(profileId: number): ProfileOfPerson {
	const saved = savedProfiles.of(profileId);
	return {
		profileId,
		name: saved?.name ?? null,
		photo: saved?.photos[0] ?? null,
	};
}

/** Whoever this account blocks is marked as not interesting in the journal. */
export function followBlocks(account: number): () => void {
	let stopped = false;
	const failed = (error: unknown) =>
		console.error("Could not note who was blocked", error);

	async function look(): Promise<void> {
		const blocked = await getBlockedUsers();
		if (stopped) return;
		await privateHistory.lookAtBlocks({
			account,
			blocked: blocked.map(({ profileId }) => profileId),
			profileOf,
		});
	}

	const stopListening = onBlocked((profileId) => {
		if (!privateHistory.open) return;
		privateHistory
			.noteBlocked(profileOf(profileId))
			.then(look)
			.catch(failed);
	});
	const stopWatching = $effect.root(() => {
		$effect(() => {
			if (privateHistory.open) untrack(() => void look().catch(failed));
		});
	});
	return () => {
		stopped = true;
		stopListening();
		stopWatching();
	};
}
