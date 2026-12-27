import { extra } from "#lib/extras/extras.svelte.ts";
import {
	accountScoped,
	registerAccountCache,
} from "#lib/api/account-caches.ts";
import { onSignOut } from "#lib/api/sign-out.ts";
import {
	preferencesSnapshot,
	setPreferences,
} from "#lib/app-data/preferences.svelte.ts";
import { reconciler } from "#lib/util/reconcile.ts";
import { keepClosedChat } from "#lib/blocked-chats/keep-closed.ts";
import { oldChats } from "#lib/old-chats/old-chats.svelte.ts";
import { ChatCacheState } from "./chat-cache-state.svelte";
import { nativeChatCacheStore } from "./store";

const START_DELAY_MS = 4000;

const getOrCreate = accountScoped(
	(ourProfileId) =>
		new ChatCacheState({
			ourProfileId,
			store: nativeChatCacheStore(ourProfileId),
			paused: preferencesSnapshot().chatCachePaused,
			media: () => preferencesSnapshot().chatCacheMedia,
			keepClosed: (chat) => keepClosedChat({ ourProfileId, chat }),
			keepRestored: async ({ id }) => {
				await oldChats.take({
					...{ account: ourProfileId, name: "", media: true },
					chat: id,
				});
			},
		}),
);

let current: ChatCacheState | null = $state.raw(null);
// Signing out deletes the files, so nothing may write to them after that.
onSignOut(async () => {
	await current?.destroy();
});
registerAccountCache({
	reset: () => {
		current = null;
	},
});

export function chatCacheEnabled(): boolean {
	return extra("chatCache") && preferencesSnapshot().chatCacheEnabled;
}

/** Null while the cache is off or nobody is signed in. */
export function chatCache(): ChatCacheState | null {
	return chatCacheEnabled() ? current : null;
}

/** Starts caching shortly after launch, once the first screen has loaded. */
export function startChatCache(ourProfileId: number): () => void {
	const cache = getOrCreate(ourProfileId);
	current = cache;
	const timer = setTimeout(() => void cache.sync(), START_DELAY_MS);
	const stopReconciling = reconciler.subscribe(() => void cache.sync());
	return () => {
		clearTimeout(timer);
		stopReconciling();
		cache.suspend();
	};
}

export async function pauseChatCache(paused: boolean): Promise<void> {
	if (paused) current?.pause();
	else current?.resume();
	await setPreferences({ chatCachePaused: paused });
}

/** What was saved stays when it is turned off. */
export async function saveChatMedia(on: boolean): Promise<void> {
	await setPreferences({ chatCacheMedia: on });
	current?.recount();
	void current?.sync();
}

export async function clearChatCache(): Promise<void> {
	await pauseChatCache(true);
	await current?.clear();
}
