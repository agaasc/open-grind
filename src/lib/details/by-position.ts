import type { CachedChat } from "#lib/chat-cache/model.ts";
import type { Conversation } from "#lib/model/messaging/conversations.ts";

/**
 * Grindr filters the inbox by what the profiles say. This adds those whose
 * position only we know, and leaves out those of whom we know better.
 */
export function byPosition({
	entries,
	wanted,
	chats,
	positionOf,
}: {
	entries: readonly Conversation[];
	wanted: readonly number[];
	/** Those saved on this device, none when other filters are on as well. */
	chats: readonly CachedChat[];
	/** The one we gave him. */
	positionOf: (profileId: number) => number | null;
}): Conversation[] {
	const fits = (profileId: number | null | undefined): boolean | null => {
		const own = profileId ? positionOf(profileId) : null;
		return own === null ? null : wanted.includes(own);
	};
	const kept = entries.filter(
		({ data }) => fits(data.participants[0]?.profileId) !== false,
	);
	const listed = new Set(entries.map(({ data }) => data.conversationId));
	const added = chats
		.filter(({ id, profileId }) => !listed.has(id) && fits(profileId))
		.map(asListed);
	if (added.length === 0) return kept;
	return [...kept, ...added].sort(
		(a, b) =>
			Number(b.data.pinned) - Number(a.data.pinned) ||
			b.data.lastActivityTimestamp - a.data.lastActivityTimestamp,
	);
}

function asListed(chat: CachedChat): Conversation {
	const text = chat.messages[0]?.text ?? null;
	return {
		type: "partial_conversation_v1",
		data: {
			conversationId: chat.id,
			name: chat.name,
			participants: [
				{
					profileId: chat.profileId ?? 0,
					primaryMediaHash: chat.photo as never,
					position: null,
					isInAList: false,
					hasDatingPotential: false,
				},
			],
			lastActivityTimestamp: chat.lastActivity as never,
			unreadCount: 0,
			preview: text === null ? null : { type: "Text", text },
			...{ muted: false, pinned: false, favorite: false },
			rightNow: "NOT_ACTIVE",
			hasUnreadThrob: false,
		},
	};
}
