import { chatCache } from "#lib/chat-cache/chat-cache.svelte.ts";
import type { CachedChat } from "#lib/chat-cache/model.ts";
import { talkedLast } from "./talking.ts";

/** A chat gets another list with every change, so each is read only once. */
const readBefore = new WeakMap<CachedChat["messages"], number | null>();

function lastTalk({ messages }: CachedChat): number | null {
	const known = readBefore.get(messages);
	if (known !== undefined) return known;
	const at = talkedLast(messages);
	readBefore.set(messages, at);
	return at;
}

/** When he and each of them last talked, and not only wrote. */
export const talks = (): Map<number, number> =>
	new Map(
		(chatCache()?.chats ?? []).flatMap((chat) => {
			const at = chat.profileId === null ? null : lastTalk(chat);
			return at === null || chat.profileId === null
				? []
				: [[chat.profileId, at] as const];
		}),
	);
