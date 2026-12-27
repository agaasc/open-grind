import { chatCache } from "#lib/chat-cache/chat-cache.svelte.ts";

/** Everyone with a chat, whoever wrote and whether or not he answered. */
export function textedProfiles(): Set<number> {
	return new Set(
		(chatCache()?.chats ?? []).flatMap(({ profileId }) => profileId ?? []),
	);
}

/**
 * Everyone we wrote to, and whether he ever wrote back. A reaction alone is
 * no answer.
 */
export function repliesByProfile(): Map<number, boolean> {
	const replies = new Map<number, boolean>();
	for (const { profileId, messages } of chatCache()?.chats ?? []) {
		if (profileId === null) continue;
		const written = messages.filter(({ reaction }) => !reaction);
		if (!written.some(({ mine }) => mine)) continue;
		replies.set(
			profileId,
			written.some(({ mine }) => !mine),
		);
	}
	return replies;
}

/** False while older chats are still missing, so an answer may be wrong. */
export const knowsEveryChat = (): boolean => chatCache()?.upToDate ?? false;
