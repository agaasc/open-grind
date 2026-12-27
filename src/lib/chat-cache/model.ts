import z from "zod";

import type { Conversation } from "#lib/model/messaging/conversations.ts";
import { type Profile, profileSchema } from "#lib/model/users/profiles.ts";
import type { ApiResponseMessage } from "#lib/model/messaging/messages.ts";

const cachedMediaSchema = z.object({
	type: z.enum(["photo", "video", "audio"]),
	width: z.number().nullable(),
	height: z.number().nullable(),
});

export type CachedMedia = z.infer<typeof cachedMediaSchema>;

const cachedMessageSchema = z.object({
	id: z.string(),
	at: z.number(),
	mine: z.boolean(),
	/** Null for a photo, a voice message or anything else without words. */
	text: z.string().nullable(),
	/** Only a reaction to a photo, which older caches do not tell. */
	reaction: z.boolean().optional(),
	/** Its photo, video or voice is saved on this device under its id. */
	media: cachedMediaSchema.optional(),
	/** Taken back by whoever sent it, so its media goes too. */
	unsent: z.boolean().optional(),
});

export type CachedMessage = z.infer<typeof cachedMessageSchema>;

export const cachedChatSchema = z.object({
	kind: z.literal("chat"),
	id: z.string(),
	name: z.string(),
	profileId: z.number().nullable(),
	photo: z.string().nullable(),
	/** Which profile photo of his is saved on this device, see `faceId`. */
	face: z.string().optional(),
	/** A profile photo that could not be fetched, and how often. */
	faceMissed: z.object({ photo: z.string(), times: z.number() }).optional(),
	/** His profile as it was, null when Grindr showed none any more. */
	info: z
		.object({ at: z.number(), profile: z.unknown().nullable() })
		.optional(),
	lastActivity: z.number(),
	/** Newest first. */
	messages: z.array(cachedMessageSchema),
	/** Everything from here back to the oldest cached message is present. */
	headAt: z.number().nullable(),
	/** The activity the last finished sync has seen. */
	syncedTo: z.number(),
	olderKey: z.string().nullable(),
	complete: z.boolean(),
	/** From a backup, and Grindr has not listed it since. */
	restored: z.boolean().optional(),
	/** How far saving its photos and videos is. Absent when never begun. */
	media: z
		.object({ done: z.boolean(), missed: z.number(), tries: z.number() })
		.optional(),
});

export type CachedChat = z.infer<typeof cachedChatSchema>;

/** The name a saved profile photo has among the photos of the chats. */
/** What only counted at that moment is left out. */
export const savedProfile = (profile: Profile): Profile => ({
	...profile,
	...{ onlineUntil: null, seen: null, lastViewed: null, distance: null },
	...{ rightNow: "NOT_ACTIVE", rightNowText: null, rightNowPosted: null },
	...{ rightNowThumbnailUrl: null, rightNowFullImageUrl: null },
	...{ rightNowMedias: [], rightNowDistance: null, travelPlans: [] },
	...{ isNew: false, isVisiting: false, unreadCount: 0 },
});

/** The saved profile, unless there is none that this version can read. */
export function profileOf({ info }: Pick<CachedChat, "info">): Profile | null {
	if (!info?.profile) return null;
	return profileSchema.safeParse(info.profile).data ?? null;
}

export const faceId = (photo: string): string => `face:${photo}`;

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

const NO_LIMIT = 2_147_483_647;

/**
 * What can be saved of a message, with its fresh link. Whoever sends a photo or
 * a video to be seen once or a few times set that limit on purpose, so those
 * are never saved. Albums have their own rules in the photo vault.
 */
export function savableMedia(
	message: ApiResponseMessage,
): { url: string; media: CachedMedia } | null {
	if (message.unsent) return null;
	switch (message.type) {
		case "Image": {
			const { url, width, height } = message.body;
			return { url, media: { type: "photo", width, height } };
		}
		case "Audio":
			return {
				url: message.body.url,
				media: { type: "audio", width: null, height: null },
			};
		case "Video":
		case "PrivateVideo": {
			const { url, maxViews, viewsRemaining } = message.body;
			const unlimited =
				(maxViews === null || maxViews >= NO_LIMIT) &&
				(viewsRemaining === undefined || viewsRemaining >= NO_LIMIT);
			return url === null || !unlimited
				? null
				: { url, media: { type: "video", width: null, height: null } };
		}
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
		...(message.unsent && { unsent: true }),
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
	for (const message of incoming) {
		const media = byId.get(message.id)?.media;
		byId.set(
			message.id,
			media === undefined || message.unsent
				? message
				: { media, ...message },
		);
	}
	return [...byId.values()].sort((a, b) => b.at - a.at);
}

export function isSynced(chat: CachedChat): boolean {
	return chat.complete && chat.syncedTo >= chat.lastActivity;
}
