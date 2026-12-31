import { chatCache } from "#lib/chat-cache/chat-cache.svelte.ts";
import type { CachedChat } from "#lib/chat-cache/model.ts";
import { isMyMeets } from "#lib/mymeets/here.ts";
import { savedProfiles } from "#lib/saved-profiles/saved-profiles.svelte.ts";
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
	isMyMeets ? toldTalks() : ownTalks();

/** As Open Grind tells MyMeets, which has no chats itself. */
const toldTalks = (): Map<number, number> =>
	new Map(
		savedProfiles.all.flatMap(({ id, contact }) =>
			contact?.talkedAt == null ? [] : [[id, contact.talkedAt] as const],
		),
	);

const ownTalks = (): Map<number, number> =>
	new Map(
		(chatCache()?.chats ?? []).flatMap((chat) => {
			const at = chat.profileId === null ? null : lastTalk(chat);
			return at === null || chat.profileId === null
				? []
				: [[chat.profileId, at] as const];
		}),
	);
