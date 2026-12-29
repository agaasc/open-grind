import { untrack } from "svelte";

import { chatCache } from "#lib/chat-cache/chat-cache.svelte.ts";
import { ownSettings } from "#lib/archive/settings.ts";
import { nativeArchive } from "#lib/archive/native.ts";
import { privateHistory } from "./private-history.svelte";
import { repliesByProfile } from "./texted.svelte";

/** The journal and the settings. The rest is not touched by it. */
async function backup(): Promise<void> {
	await nativeArchive.create({
		settings: JSON.stringify(ownSettings()),
		...{ media: false, vault: false },
		extras: {
			...{ chats: false, chatMedia: false, oldChats: false },
			...{ profiles: false, names: [] },
		},
	});
}

/** The chats say who wrote, but they may be switched off. */
const WAITS_FOR_CHATS_MS = 20_000;

/** Records of an earlier version are backed up before they are written anew. */
export function finishUpgrades(): () => void {
	let waited = $state(false);
	const timer = setTimeout(() => (waited = true), WAITS_FOR_CHATS_MS);
	const stop = $effect.root(() => {
		$effect(() => {
			if (!privateHistory.outdated) return;
			if (chatCache() === null && !waited) return;
			untrack(() => {
				const replies = repliesByProfile();
				privateHistory
					.finishUpgrade({
						backup,
						bothWrote: (profileId) =>
							replies.get(profileId) === true,
					})
					// The next start tries again, and until then all is read.
					.catch((error: unknown) =>
						console.error("Could not upgrade the journal", error),
					);
			});
		});
	});
	return () => {
		clearTimeout(timer);
		stop();
	};
}
