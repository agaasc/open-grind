import type { ApiResponseMessage } from "#lib/model/messaging/messages.ts";
import type { CachedChat } from "#lib/chat-cache/model.ts";
import type { SharedAlbum } from "#lib/model/messaging/albums.ts";
import { albumsOf, type ChatToSave, mediaOf } from "./chat-saver.svelte";
import type { VaultGroup, VaultSource } from "./model";
import { chatPhotosGroup, receivedAlbumGroupId } from "./sources";

/** One person's single photos and videos. */
export type PlannedMedia = {
	group: VaultGroup;
	/** To ask for a fresh link. Null for a chat of another account. */
	conversationId: string | null;
	sources: VaultSource[];
};

export type PlannedAlbum = {
	albumId: number;
	profileId: number;
	person: string | null;
	photos: number;
	videos: number;
};

export type ImportPlan = {
	media: PlannedMedia[];
	albums: PlannedAlbum[];
	photos: number;
	videos: number;
	/** On this device already, measured. */
	bytesHere: number;
	/** Still at Grindr, which does not say how large it is. */
	bytesToLoad: number;
	/** Sent to be seen once, a few times, or for a limited time. */
	limited: number;
	/** Chats that Grindr did not give. */
	unread: number;
	/** Null when the device does not say it. */
	free: number | null;
};

/** What they mostly are, until there are some to measure. */
export const USUAL_BYTES = { photo: 350_000, video: 6_000_000 };

/**
 * Whether the cache can not tell what he sent: something without words that
 * may be a picture, or messages that are not there yet.
 */
export function needsReading({
	complete,
	restored,
	media,
	messages,
}: CachedChat): boolean {
	// Grindr lists it no longer, so there is nothing to read.
	if (restored) return false;
	if (!complete) return true;
	return (
		media?.done !== true &&
		messages.some(
			({ mine, unsent, text, reaction, media: saved }) =>
				!mine && !unsent && !reaction && text === null && !saved,
		)
	);
}

/** What he sent that the cache has saved, oldest first. */
export function cachedSources({
	chat: { messages },
	account,
}: {
	chat: Pick<CachedChat, "messages">;
	account: number;
}): VaultSource[] {
	return messages
		.flatMap(({ id, mine, unsent, media }): VaultSource[] =>
			mine || unsent || media === undefined || media.type === "audio"
				? []
				: [
						{
							...{ origin: id, url: "" },
							video: media.type === "video",
							saved: { account, message: id },
						},
					],
		)
		.reverse();
}

/** Those of the cache first, they need no loading. */
export function plannedMedia({
	chat: { conversationId, profileId, name },
	cached,
	read,
	has,
}: {
	chat: Pick<ChatToSave, "conversationId" | "profileId" | "name">;
	cached: readonly VaultSource[];
	/** Every message of the chat, when it was read for this. */
	read: readonly ApiResponseMessage[] | null;
	has: (group: string, origin: string) => boolean;
}): { media: PlannedMedia; limited: number } {
	const group = chatPhotosGroup({ profileId, name });
	const found = mediaOf({ messages: read ?? [], profileId });
	const here = new Set(cached.map(({ origin }) => origin));
	const loaded = [...found.photos.sources, ...found.videos.sources].filter(
		({ origin }) => !here.has(origin),
	);
	return {
		media: {
			...{ group, conversationId },
			sources: [...cached, ...loaded].filter(
				({ origin }) => !has(group.id, origin),
			),
		},
		limited: found.photos.limited + found.videos.limited,
	};
}

/** The albums of one person that may be kept and are not whole here yet. */
export function plannedAlbums({
	albums,
	messages,
	profileId,
	person,
	held,
}: {
	albums: readonly SharedAlbum[];
	messages: readonly ApiResponseMessage[];
	profileId: number;
	person: string | null;
	/** How many of an album the vault has. */
	held: (group: string) => number;
}): { albums: PlannedAlbum[]; limited: number } {
	const { free, limited } = albumsOf({
		...{ albums, messages },
		chat: { profileId, name: person },
	});
	const planned = free.flatMap((albumId): PlannedAlbum[] => {
		const { imageCount = 1, videoCount = 0 } =
			albums.find((album) => album.albumId === albumId)?.contentCount ??
			{};
		const have = held(receivedAlbumGroupId(albumId));
		// Which ones are missing shows only when it is opened.
		const photos = Math.max(0, imageCount - have);
		const videos = Math.max(0, videoCount - Math.max(0, have - imageCount));
		return photos + videos === 0
			? []
			: [{ ...{ albumId, profileId, person }, photos, videos }];
	});
	return { albums: planned, limited };
}

const average = (sizes: readonly number[], usual: number): number =>
	sizes.length === 0
		? usual
		: sizes.reduce((sum, size) => sum + size, 0) / sizes.length;

/** Measures what is here, and judges the rest by it. */
export function measured({
	media,
	albums,
	sizeOf,
	known,
	...rest
}: Pick<ImportPlan, "media" | "albums" | "limited" | "unread" | "free"> & {
	/** 0 when it is not on this device after all. */
	sizeOf: (source: VaultSource) => number;
	/** Those in the vault already, as an example. */
	known: readonly { video: boolean; size: number }[];
}): ImportPlan {
	const examples = [...known];
	let bytesHere = 0;
	const toLoad = { photo: 0, video: 0 };
	const total = { photo: 0, video: 0 };
	const kind = (video: boolean) => (video ? "video" : "photo");
	const kept = media.flatMap((one): PlannedMedia[] => {
		const sources = one.sources.flatMap((source): VaultSource[] => {
			const { saved, video } = source;
			const size = saved === undefined ? 0 : sizeOf(source);
			// Of another account, and it did not come along.
			if (size === 0 && one.conversationId === null) return [];
			total[kind(video)] += 1;
			if (size === 0) {
				toLoad[kind(video)] += 1;
				return [{ ...source, saved: undefined }];
			}
			bytesHere += size;
			examples.push({ video, size });
			return [source];
		});
		return sources.length === 0 ? [] : [{ ...one, sources }];
	});
	for (const { photos, videos } of albums) {
		for (const count of [toLoad, total]) {
			count.photo += photos;
			count.video += videos;
		}
	}
	const each = (video: boolean) =>
		average(
			examples
				.filter((one) => one.video === video)
				.map(({ size }) => size),
			USUAL_BYTES[kind(video)],
		);
	return {
		...{ media: kept, albums, ...rest, bytesHere },
		...{ photos: total.photo, videos: total.video },
		bytesToLoad: Math.round(
			toLoad.photo * each(false) + toLoad.video * each(true),
		),
	};
}
