import z from "zod";

import type { Conversation } from "#lib/model/messaging/conversations.ts";
import type { ApiResponseMessage } from "#lib/model/messaging/messages.ts";

const cachedMessageSchema = z.object({
	id: z.string(),
	at: z.number(),
	mine: z.boolean(),
	/** Null for a photo, a voice message or anything else without words. */
	text: z.string().nullable(),
	/** Only a reaction to a photo, which older caches do not tell. */
	reaction: z.boolean().optional(),
});

export type CachedMessage = z.infer<typeof cachedMessageSchema>;

export const cachedChatSchema = z.object({
	kind: z.literal("chat"),
	id: z.string(),
	name: z.string(),
	profileId: z.number().nullable(),
	photo: z.string().nullable(),
	lastActivity: z.number(),
	/** Newest first. */
	messages: z.array(cachedMessageSchema),
	/** Everything from here back to the oldest cached message is present. */
	headAt: z.number().nullable(),
	/** The activity the last finished sync has seen. */
	syncedTo: z.number(),
	olderKey: z.string().nullable(),
	complete: z.boolean(),
});

export type CachedChat = z.infer<typeof cachedChatSchema>;

const cacheStateSchema = z.object({
	kind: z.literal("state"),
	listedAt: z.number().nullable(),
	updatedAt: z.number().nullable(),
});

export type CacheState = z.infer<typeof cacheStateSchema>;

export const cacheRecordSchema = z.discriminatedUnion("kind", [
	cachedChatSchema,
	cacheStateSchema,
]);

export function messageText(message: ApiResponseMessage): string | null {
	if (message.unsent) return null;
	switch (message.type) {
		case "Text":
			return message.body.text;
		case "AlbumContentReply":
			return message.body.albumContentReply ?? null;
		case "ProfilePhotoReply":
			return message.body.photoContentReply ?? null;
		default:
			return null;
	}
}

export function toCachedMessage({
	message,
	ourProfileId,
}: {
	message: ApiResponseMessage;
	ourProfileId: number;
}): CachedMessage {
	return {
		id: message.messageId,
		at: message.timestamp,
		mine: message.senderId === ourProfileId,
		text: messageText(message),
		...(message.type === "AlbumContentReaction" && { reaction: true }),
	};
}

export function newCachedChat({ data }: Conversation): CachedChat {
	const [participant] = data.participants;
	return {
		kind: "chat",
		id: data.conversationId,
		name: data.name,
		profileId: participant?.profileId ?? null,
		photo: participant?.primaryMediaHash ?? null,
		lastActivity: data.lastActivityTimestamp,
		messages: [],
		headAt: null,
		syncedTo: 0,
		olderKey: null,
		complete: false,
	};
}

/** Newest first, one entry per id, `incoming` winning over what is cached. */
export function mergeMessages({
	cached,
	incoming,
}: {
	cached: readonly CachedMessage[];
	incoming: readonly CachedMessage[];
}): CachedMessage[] {
	const byId = new Map(cached.map((message) => [message.id, message]));
	for (const message of incoming) byId.set(message.id, message);
	return [...byId.values()].sort((a, b) => b.at - a.at);
}

export function isSynced(chat: CachedChat): boolean {
	return chat.complete && chat.syncedTo >= chat.lastActivity;
}
