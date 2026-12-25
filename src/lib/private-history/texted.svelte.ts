import { chatCache } from "#lib/chat-cache/chat-cache.svelte.ts";

/** Everyone with a chat, whoever wrote and whether or not he answered. */
export function textedProfiles(): Set<number> {
	return new Set(
		(chatCache()?.chats ?? []).flatMap(({ profileId }) => profileId ?? []),
	);
}

/** False while older chats are still missing, so an answer may be wrong. */
export const knowsEveryChat = (): boolean => chatCache()?.upToDate ?? false;
