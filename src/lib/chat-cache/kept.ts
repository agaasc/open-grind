import z from "zod";

import {
	type CachedChat,
	cachedChatSchema,
	faceId,
	mergeMessages,
} from "./model";

/** A chat from a backup, and which of its photos came along. */
export const keptChatSchema = z.object({
	chat: cachedChatSchema,
	media: z.array(z.string()),
});
export type KeptChat = z.infer<typeof keptChatSchema>;

/**
 * Puts what a backup brought into a chat that is not cached yet. Then only what
 * came after the backup is left to fetch.
 */
export function takeKept({
	chat,
	kept: { chat: kept, media: ids },
	media,
}: {
	chat: CachedChat;
	kept: KeptChat;
	/** Whether photos, videos and voice messages are saved too. */
	media: boolean;
}): void {
	const here = new Set(ids);
	let missing = false;
	const messages = kept.messages.map((message) => {
		if (message.media === undefined || here.has(message.id)) return message;
		missing = true;
		const { media: _notHere, ...words } = message;
		void _notHere;
		return words;
	});
	const began = chat.headAt !== null;
	chat.messages = mergeMessages({
		cached: messages,
		incoming: chat.messages,
	});
	// Reaches from its start to `headAt` without a hole. What was fetched here
	// so far may not touch it, so reading starts from there again.
	if ((kept.complete && !chat.complete) || !began) {
		chat.headAt = kept.headAt;
		chat.olderKey = kept.olderKey;
		chat.complete = kept.complete;
		chat.syncedTo = kept.syncedTo;
		if (media && kept.media !== undefined)
			chat.media = {
				...kept.media,
				done: kept.media.done && !missing,
			};
	} else if (media && kept.complete && kept.media?.done && !missing) {
		chat.media = kept.media;
	}
	if (kept.info && (chat.info === undefined || kept.info.at > chat.info.at))
		chat.info = kept.info;
	if (kept.face !== undefined && here.has(faceId(kept.face)))
		chat.face ??= kept.face;
}
