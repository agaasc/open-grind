import { extra } from "#lib/extras/extras.svelte.ts";
import { chatCache } from "#lib/chat-cache/chat-cache.svelte.ts";
import type { CachedChat, CachedMessage } from "#lib/chat-cache/model.ts";
import type { ApiResponseMessage } from "#lib/model/messaging/messages.ts";
import {
	newestIn,
	oldChats,
	oldFaceUrl,
	oldMediaUrl,
} from "#lib/old-chats/old-chats.svelte.ts";

export type KeptConversation = {
	/** Newest first. */
	messages: ApiResponseMessage[];
	/** The copy of his picture, when there is one. */
	face: string | null;
	profile: {
		distance: null;
		mediaHash: string | null;
		name: string | null;
		onlineUntil: null;
		profileId: number;
		showDistance: false;
	};
};

/** A video without a limit, the others are never kept. */
const NO_LIMIT = 2_147_483_647;

/** Stands for a photo or something else that was not kept. */
export const NOT_KEPT = "NotKept";

function bodyOf({
	message: { text, media },
	url,
	index,
}: {
	message: CachedMessage;
	url: string;
	index: number;
}): Pick<ApiResponseMessage, "type" | "body"> {
	if (media?.type === "photo") {
		const { width, height } = media;
		const body = { mediaId: index + 1, imageHash: "", url, width, height };
		return {
			type: "Image",
			body: { ...body, takenOnGrindr: false, createdAt: null },
		} as never;
	}
	if (media?.type === "video") {
		const body = { mediaId: null, url, contentType: null, length: 0 };
		const views = { maxViews: null, viewsRemaining: NO_LIMIT };
		return { type: "Video", body: { ...body, ...views, looping: false } };
	}
	if (media?.type === "audio") {
		const body = { mediaId: index + 1, mediaHash: null, url };
		const rest = { contentType: null, length: null, expiresAt: null };
		return { type: "Audio", body: { ...body, ...rest } };
	}
	return text === null
		? { type: "Unknown", body: NOT_KEPT }
		: { type: "Text", body: { text } };
}

/** A saved chat, the way Grindr would have sent it. */
export function asConversation({
	chat,
	ourProfileId,
	profileId,
	urlOf,
}: {
	chat: CachedChat;
	ourProfileId: number;
	profileId: number;
	urlOf: (id: string) => string;
}): ApiResponseMessage[] {
	return chat.messages
		.filter(({ reaction }) => !reaction)
		.map(
			(message, index) =>
				({
					...bodyOf({ message, url: urlOf(message.id), index }),
					messageId: message.id,
					conversationId: chat.id,
					senderId: message.mine ? ourProfileId : profileId,
					timestamp: message.at,
					unsent: message.unsent ?? false,
					reactions: [],
					dynamic: false,
				}) as unknown as ApiResponseMessage,
		);
}

/** The chat as it is on this device, for when Grindr opens it no longer. */
export async function keptConversation({
	conversationId,
	ourProfileId,
}: {
	conversationId: string;
	ourProfileId: number;
}): Promise<KeptConversation | null> {
	if (!extra("gone")) return null;
	const copy = () =>
		oldChats
			.account(ourProfileId)
			?.chats.find(({ id }) => id === conversationId);
	const cached = chatCache()?.chat(conversationId);
	try {
		await oldChats.load();
		const had = copy();
		// Only the copy has photos that can be shown, and it outlives the cache.
		if (
			cached !== undefined &&
			cached.messages.length > 0 &&
			(had === undefined || newestIn(cached) > newestIn(had))
		)
			await oldChats.take({
				...{ account: ourProfileId, name: "", media: true },
				chat: conversationId,
			});
	} catch (error) {
		console.warn(error);
	}
	const kept = copy() ?? cached;
	if (kept === undefined || kept.messages.length === 0) return null;
	const profileId =
		kept.profileId ??
		conversationId
			.split(":")
			.map(Number)
			.find((id) => id !== ourProfileId);
	if (profileId === undefined || !Number.isFinite(profileId)) return null;
	return {
		messages: asConversation({
			...{ chat: kept, ourProfileId, profileId },
			urlOf: (id) => oldMediaUrl({ account: ourProfileId, id }),
		}),
		face: oldFaceUrl({ account: ourProfileId, ...kept }),
		profile: {
			...{ distance: null, onlineUntil: null, showDistance: false },
			...{ mediaHash: kept.photo, name: kept.name || null, profileId },
		},
	};
}
