import {
	getAlbumContent,
	getAlbumsSharedBy,
} from "#lib/api/messaging/albums.ts";
import { getConversationMessages } from "#lib/api/messaging/messages.ts";
import { type CachedChat, savableMedia } from "#lib/chat-cache/model.ts";
import type { SharedAlbum } from "#lib/model/messaging/albums.ts";
import type { ApiResponseMessage } from "#lib/model/messaging/messages.ts";
import {
	newestIn,
	type OldAccount,
	oldFaceUrl,
} from "#lib/old-chats/old-chats.svelte.ts";
import type { VaultGroup, VaultSource } from "./model";
import {
	albumSources,
	chatPhotosGroup,
	keepableAlbum,
	receivedAlbumGroup,
} from "./sources";
import type { VaultState } from "./vault-state.svelte";

export type ChatToSave = {
	conversationId: string;
	profileId: number;
	name: string | null;
	photo: string | null;
	lastActivity: number;
	/** From another account, so only what came along with its chats. */
	old?: { account: string; face: string | null; sources: VaultSource[] };
};

export const KINDS = ["photos", "videos", "albums"] as const;
export type SaveKind = (typeof KINDS)[number];

export type SavedFromChats = Record<SaveKind, number> & {
	/** Sent to be seen once, a few times, or for a limited time. */
	limited: number;
	failed: number;
	/** Chats that Grindr did not give. */
	unread: number;
	stopped: boolean;
};

const PAGE_PAUSE_MS = 1000;

/** Chats with something without words, the others have nothing to save. */
export const chatsToSave = (chats: readonly CachedChat[]): ChatToSave[] =>
	chats
		.flatMap(({ id, profileId, name, photo, lastActivity, messages }) =>
			profileId !== null &&
			messages.some(
				({ text, mine, reaction, unsent }) =>
					text === null && !mine && !reaction && !unsent,
			)
				? {
						...{ conversationId: id, profileId, photo },
						...{ name: name || null, lastActivity },
					}
				: [],
		)
		.sort((a, b) => b.lastActivity - a.lastActivity);

/**
 * Grindr gives only the chats of the account that is signed in. Those brought
 * from another one have their photos and videos on this device.
 */
export function oldChatsToSave({
	accounts,
	known,
	profileId: only,
}: {
	accounts: readonly OldAccount[];
	/** Chats of the account in use, which Grindr still gives. */
	known: ReadonlySet<string>;
	/** Only those with him. */
	profileId?: number;
}): ChatToSave[] {
	return accounts
		.flatMap(({ id: account, name: accountName, chats }) =>
			chats.flatMap((chat) => {
				const { id, profileId, name, photo, messages } = chat;
				if (profileId === null || known.has(id)) return [];
				if (only !== undefined && profileId !== only) return [];
				const sources = messages
					.filter(({ mine, unsent }) => !mine && !unsent)
					.flatMap(({ id: message, media }) =>
						media === undefined || media.type === "audio"
							? []
							: {
									...{ origin: message, url: "" },
									video: media.type === "video",
									saved: { account, message },
								},
					)
					.reverse();
				return sources.length === 0
					? []
					: {
							...{ conversationId: id, profileId, photo },
							name: name || null,
							lastActivity: newestIn(chat),
							old: {
								...{ account: accountName, sources },
								face: oldFaceUrl({ ...chat, account }),
							},
						};
			}),
		)
		.sort((a, b) => b.lastActivity - a.lastActivity);
}

/** Whether he ever sent something that can be in the vault. */
export function sentSomething({
	messages,
	profileId,
	cached,
}: {
	/** Those that are loaded, which say it exactly. */
	messages: readonly ApiResponseMessage[];
	profileId: number;
	cached: CachedChat | undefined;
}): boolean {
	const isLoaded = new Set(messages.map(({ messageId }) => messageId));
	const { photos, videos } = mediaOf({ messages, profileId });
	return (
		photos.sources.length + videos.sources.length > 0 ||
		messages.some(
			(message) =>
				keepableAlbum({
					message,
					peer: { profileId, name: null },
				}) !== null,
		) ||
		(cached?.messages ?? []).some(
			({ id, mine, unsent, text, reaction, media }) =>
				!mine &&
				!unsent &&
				!isLoaded.has(id) &&
				(media === undefined
					? // Not looked at yet, so it may be one.
						!cached?.media?.done && text === null && !reaction
					: media.type !== "audio"),
		)
	);
}

/** The single photos and videos he sent, oldest first. */
export function mediaOf({
	messages,
	profileId,
}: {
	messages: readonly ApiResponseMessage[];
	profileId: number;
}): Record<"photos" | "videos", { sources: VaultSource[]; limited: number }> {
	const found = {
		photos: { sources: [] as VaultSource[], limited: 0 },
		videos: { sources: [] as VaultSource[], limited: 0 },
	};
	for (const message of messages.toReversed()) {
		if (message.unsent || message.senderId !== profileId) continue;
		const { type, messageId: origin } = message;
		const savable = savableMedia(message);
		if (savable === null) {
			if (type === "ExpiringImage") found.photos.limited += 1;
			if (type === "Video" || type === "PrivateVideo")
				found.videos.limited += 1;
			continue;
		}
		if (savable.media.type === "audio") continue;
		const video = savable.media.type === "video";
		found[video ? "videos" : "photos"].sources.push({
			...{ origin, url: savable.url, video },
		});
	}
	return found;
}

/**
 * The albums he shares now without a limit. When Grindr does not say what he
 * chose, his message has to. Unknown is never saved.
 */
export function albumsOf({
	albums,
	messages,
	chat: { profileId, name },
}: {
	albums: readonly SharedAlbum[];
	messages: readonly ApiResponseMessage[];
	chat: Pick<ChatToSave, "profileId" | "name">;
}): { free: number[]; limited: number } {
	const peer = { profileId, name };
	const said = new Set(
		messages.flatMap(
			(message) => keepableAlbum({ message, peer })?.albumId ?? [],
		),
	);
	const open = albums.filter(({ albumViewable }) => albumViewable);
	const free = open.filter(({ albumId, expirationType }) =>
		expirationType ? expirationType === "INDEFINITE" : said.has(albumId),
	);
	return {
		free: free.map(({ albumId }) => albumId),
		limited: open.length - free.length,
	};
}

/** Every message of a chat, newest first, page by page. */
export async function readChat({
	conversationId,
	load,
	wait,
	stopped,
}: {
	conversationId: string;
	load: typeof getConversationMessages;
	wait: () => Promise<void>;
	stopped: () => boolean;
}): Promise<ApiResponseMessage[]> {
	const messages = new Map<string, ApiResponseMessage>();
	let pageKey: string | undefined;
	while (!stopped()) {
		await wait();
		const page = await load({ conversationId, pageKey });
		const oldest = page.messages.at(-1)?.messageId;
		if (oldest === undefined || oldest === pageKey) break;
		for (const message of page.messages)
			messages.set(message.messageId, message);
		pageKey = oldest;
	}
	return [...messages.values()].sort((a, b) => b.timestamp - a.timestamp);
}

/** Saves what others sent in whole chats into the vault. */
export class ChatSaver {
	running = $state(false);
	/** The chat it is at, from 1. */
	at = $state(0);
	total = $state(0);
	saved = $state(0);
	/** Shown until it is closed. */
	result = $state.raw<SavedFromChats | null>(null);
	#stop = false;
	readonly #vault: Pick<VaultState, "unlock" | "keep">;
	readonly #messages: typeof getConversationMessages;
	readonly #albums: typeof getAlbumsSharedBy;
	readonly #content: typeof getAlbumContent;
	readonly #wait: () => Promise<void>;

	constructor({
		vault,
		messages = getConversationMessages,
		albums = getAlbumsSharedBy,
		content = getAlbumContent,
		wait = () =>
			new Promise((resolve) => setTimeout(resolve, PAGE_PAUSE_MS)),
	}: {
		vault: Pick<VaultState, "unlock" | "keep">;
		messages?: typeof getConversationMessages;
		albums?: typeof getAlbumsSharedBy;
		content?: typeof getAlbumContent;
		wait?: () => Promise<void>;
	}) {
		this.#vault = vault;
		this.#messages = messages;
		this.#albums = albums;
		this.#content = content;
		this.#wait = wait;
	}

	/** Ends after what it is saving now. What was saved stays. */
	stop(): void {
		this.#stop = true;
	}

	#read(conversationId: string): Promise<ApiResponseMessage[]> {
		return readChat({
			...{ conversationId, load: this.#messages, wait: this.#wait },
			stopped: () => this.#stop,
		});
	}

	async #keep(
		group: VaultGroup,
		sources: readonly VaultSource[],
		result: SavedFromChats,
	): Promise<number> {
		if (sources.length === 0) return 0;
		const { saved, failed } = await this.#vault.keep(group, sources);
		this.saved += saved;
		result.failed += failed;
		return saved;
	}

	async #one(
		chat: ChatToSave,
		kinds: ReadonlySet<SaveKind>,
		result: SavedFromChats,
	): Promise<void> {
		const { conversationId, profileId, name, old } = chat;
		if (old !== undefined) {
			const group = chatPhotosGroup({ profileId, name });
			for (const kind of ["photos", "videos"] as const) {
				if (!kinds.has(kind) || this.#stop) continue;
				const video = kind === "videos";
				const sources = old.sources.filter(
					(source) => source.video === video,
				);
				result[kind] += await this.#keep(group, sources, result);
			}
			return;
		}
		const messages = await this.#read(conversationId);
		const media = mediaOf({ messages, profileId });
		for (const kind of ["photos", "videos"] as const) {
			if (!kinds.has(kind) || this.#stop) continue;
			result.limited += media[kind].limited;
			result[kind] += await this.#keep(
				chatPhotosGroup({ profileId, name }),
				media[kind].sources,
				result,
			);
		}
		if (!kinds.has("albums") || this.#stop) return;
		await this.#wait();
		const albums = await this.#albums(profileId);
		const { free, limited } = albumsOf({ albums, messages, chat });
		result.limited += limited;
		for (const albumId of free) {
			if (this.#stop) return;
			await this.#wait();
			try {
				const { albumName, content } = await this.#content(albumId);
				const saved = await this.#keep(
					receivedAlbumGroup({
						album: {
							...{ albumId, person: name },
							ownerProfileId: profileId,
						},
						title: albumName,
					}),
					albumSources(content),
					result,
				);
				if (saved > 0) result.albums += 1;
			} catch (error) {
				console.error(error);
				result.failed += 1;
			}
		}
	}

	async run({
		chats,
		kinds,
	}: {
		chats: readonly ChatToSave[];
		kinds: ReadonlySet<SaveKind>;
	}): Promise<void> {
		if (this.running) return;
		this.running = true;
		this.#stop = false;
		this.at = 0;
		this.saved = 0;
		this.total = chats.length;
		this.result = null;
		const result: SavedFromChats = {
			...{ photos: 0, videos: 0, albums: 0 },
			...{ limited: 0, failed: 0, unread: 0, stopped: false },
		};
		try {
			// Face ID first, so that nothing is loaded for a no.
			await this.#vault.unlock();
			for (const chat of chats) {
				if (this.#stop) break;
				this.at += 1;
				try {
					await this.#one(chat, kinds, result);
				} catch (error) {
					console.error(error);
					result.unread += 1;
				}
			}
			this.result = { ...result, stopped: this.#stop };
		} finally {
			this.running = false;
		}
	}
}
