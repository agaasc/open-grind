import {
	getAlbumContent,
	getAlbumFeed,
	getAlbumsSharedBy,
} from "#lib/api/messaging/albums.ts";
import {
	getConversationMessages,
	getSingleMessage,
} from "#lib/api/messaging/messages.ts";
import { type CachedChat, savableMedia } from "#lib/chat-cache/model.ts";
import { conversationIdFor } from "#lib/chat/conversation-id.ts";
import type { ApiResponseMessage } from "#lib/model/messaging/messages.ts";
import {
	type ChatToSave,
	readChat,
	type SavedFromChats,
} from "./chat-saver.svelte";
import {
	cachedSources,
	type ImportPlan,
	measured,
	needsReading,
	type PlannedAlbum,
	plannedAlbums,
	type PlannedMedia,
	plannedMedia,
} from "./import-plan";
import type { VaultKnown } from "./known.svelte";
import type { VaultGroup, VaultItem, VaultSource } from "./model";
import { albumSources, receivedAlbumGroup } from "./sources";
import type { VaultState } from "./vault-state.svelte";

const PAUSE_MS = 1000;

export type Room = { sizes: number[]; free: number | null };

type Api = {
	messages: typeof getConversationMessages;
	message: typeof getSingleMessage;
	albums: typeof getAlbumsSharedBy;
	feed: typeof getAlbumFeed;
	content: typeof getAlbumContent;
};

type Vault = Pick<
	VaultState,
	"unlock" | "keep" | "busy" | "progress" | "open" | "items"
>;

export type ImportPhase =
	| { name: "idle" }
	| { name: "counting"; at: number; total: number }
	| { name: "ready"; plan: ImportPlan }
	| { name: "saving"; plan: ImportPlan };

/** Everything they sent, counted first and saved after a yes. */
export class ImportAll {
	phase = $state.raw<ImportPhase>({ name: "idle" });
	#done = $state(0);
	#bytes = $state(0);
	#group = $state<string | null>(null);
	stopping = $state(false);
	readonly #vault: Vault;
	readonly #known: Pick<VaultKnown, "has" | "count" | "load">;
	readonly #room: (
		saved: { account: number; message: string }[],
	) => Promise<Room>;
	readonly #api: Api;
	readonly #wait: () => Promise<void>;

	constructor({
		vault,
		known,
		room,
		api = {
			messages: getConversationMessages,
			message: getSingleMessage,
			albums: getAlbumsSharedBy,
			feed: getAlbumFeed,
			content: getAlbumContent,
		},
		wait = () => new Promise((resolve) => setTimeout(resolve, PAUSE_MS)),
	}: {
		vault: Vault;
		known: Pick<VaultKnown, "has" | "count" | "load">;
		room: (saved: { account: number; message: string }[]) => Promise<Room>;
		api?: Api;
		wait?: () => Promise<void>;
	}) {
		this.#vault = vault;
		this.#known = known;
		this.#room = room;
		this.#api = api;
		this.#wait = wait;
	}

	get working(): boolean {
		return this.phase.name === "counting" || this.phase.name === "saving";
	}

	/** How many are saved, with the one it is at. */
	get done(): number {
		return this.#done + (this.#ownProgress?.done ?? 0);
	}

	get bytes(): number {
		return this.#bytes + (this.#ownProgress?.bytes ?? 0);
	}

	get #ownProgress() {
		const { progress } = this.#vault;
		return progress?.groupId === this.#group ? progress : null;
	}

	/** Ends after what it is at. What was saved stays. */
	stop(): void {
		if (this.working) this.stopping = true;
	}

	dismiss(): void {
		if (this.phase.name === "ready") this.phase = { name: "idle" };
	}

	async count({
		chats,
		old,
		account,
	}: {
		/** Those in the cache of the account that is signed in. */
		chats: readonly CachedChat[];
		old: readonly ChatToSave[];
		account: number;
	}): Promise<void> {
		if (this.phase.name !== "idle") return;
		this.stopping = false;
		this.phase = { name: "counting", at: 0, total: chats.length };
		try {
			await this.#known.load();
			const plan = await this.#look({ chats, old, account });
			this.phase = this.stopping
				? { name: "idle" }
				: { name: "ready", plan };
		} catch (error) {
			this.phase = { name: "idle" };
			throw error;
		}
	}

	async #look({
		chats,
		old,
		account,
	}: Parameters<ImportAll["count"]>[0]): Promise<ImportPlan> {
		const media: PlannedMedia[] = [];
		const albums: PlannedAlbum[] = [];
		let limited = 0;
		let unread = 0;
		const has = (group: string, origin: string) =>
			this.#known.has(group, origin);
		const readings = new Map<string, readonly ApiResponseMessage[]>();
		const read = async (conversationId: string) => {
			const before = readings.get(conversationId);
			if (before !== undefined) return before;
			const messages = await readChat({
				...{ conversationId, load: this.#api.messages },
				...{ wait: this.#wait, stopped: () => this.stopping },
			});
			readings.set(conversationId, messages);
			return messages;
		};

		// One question for all, so only those who share something are asked.
		const sharing = await this.#sharing().catch((error: unknown) => {
			// What is on this device can be saved all the same.
			console.error(error);
			unread += 1;
			return [];
		});
		const people = new Map(sharing);
		const total = chats.length + people.size;
		let at = 0;
		const next = () => (this.phase = { name: "counting", at: ++at, total });

		for (const chat of chats) {
			if (this.stopping) break;
			next();
			const { id: conversationId, profileId, name } = chat;
			if (profileId === null) continue;
			if (people.has(profileId)) people.set(profileId, name || null);
			let messages: readonly ApiResponseMessage[] | null = null;
			if (needsReading(chat)) {
				try {
					messages = await read(conversationId);
				} catch (error) {
					console.error(error);
					unread += 1;
				}
			}
			const found = plannedMedia({
				chat: { conversationId, profileId, name: name || null },
				cached: cachedSources({ chat, account }),
				...{ read: messages, has },
			});
			media.push(found.media);
			limited += found.limited;
		}
		for (const { profileId, name, old: brought } of old) {
			if (brought === undefined) continue;
			const { media: one } = plannedMedia({
				chat: { conversationId: "", profileId, name },
				...{ cached: brought.sources, read: null, has },
			});
			media.push({ ...one, conversationId: null });
		}
		for (const [profileId, person] of people) {
			if (this.stopping) break;
			next();
			try {
				await this.#wait();
				const shared = await this.#api.albums(profileId);
				// Without a word from Grindr, his message says the limit.
				const unclear = shared.some(
					({ albumViewable, expirationType }) =>
						albumViewable && !expirationType,
				);
				const found = plannedAlbums({
					...{ albums: shared, profileId, person },
					messages: unclear
						? await read(
								conversationIdFor({
									...{ profileId, ourProfileId: account },
								}),
							)
						: [],
					held: (group) => this.#known.count(group),
				});
				albums.push(...found.albums);
				limited += found.limited;
			} catch (error) {
				console.error(error);
				unread += 1;
			}
		}

		const unique = withoutDoubles(media);
		const saved = unique.flatMap(({ sources }) =>
			sources.flatMap((source) => source.saved ?? []),
		);
		const { sizes, free } = await this.#room(saved);
		const sizeBy = new Map(
			saved.map((one, index) => [one, sizes[index] ?? 0]),
		);
		return measured({
			...{ media: unique, albums, limited, unread, free },
			sizeOf: ({ saved: one }) => (one && sizeBy.get(one)) ?? 0,
			known: this.#vault.items.map(({ type, size }: VaultItem) => ({
				...{ video: type === "video", size },
			})),
		});
	}

	async #sharing(): Promise<[number, string | null][]> {
		const feed = await this.#api.feed({
			...{ isFavorite: false, isOnline: false, onlyVideo: false },
		});
		return feed.map(({ ownerProfileId, profile }) => [
			ownerProfileId,
			profile?.name || null,
		]);
	}

	/** After a yes. Answers what came of it. */
	async save(): Promise<SavedFromChats | null> {
		if (this.phase.name !== "ready") return null;
		const { plan } = this.phase;
		this.stopping = false;
		this.#done = 0;
		this.#bytes = 0;
		const result: SavedFromChats = {
			...{ photos: 0, videos: 0, albums: 0 },
			...{ limited: plan.limited, failed: 0 },
			...{ unread: plan.unread, stopped: false },
		};
		// Face ID first, so that a no leaves the question open.
		await this.#vault.unlock();
		this.phase = { name: "saving", plan };
		try {
			await this.#saveMedia(plan.media, result);
			await this.#saveAlbums(plan.albums, result);
		} catch (error) {
			// The vault was locked and stays so. What is saved stays too.
			console.error(error);
			this.stopping = true;
		} finally {
			this.phase = { name: "idle" };
		}
		return { ...result, stopped: this.stopping };
	}

	async #saveMedia(
		media: readonly PlannedMedia[],
		result: SavedFromChats,
	): Promise<void> {
		for (const { group, sources, conversationId } of media) {
			// Small bites, so that stopping does not wait for a whole chat.
			for (let from = 0; from < sources.length; from += BITE) {
				if (this.stopping) return;
				const bite = sources.slice(from, from + BITE);
				const missing = await this.#keep({
					...{ group, sources: bite },
					fresh: (left) => this.#freshMessages(left, conversationId),
				});
				result.failed += missing.length;
				const gone = new Set(missing.map(({ origin }) => origin));
				for (const { origin, video } of bite)
					if (!gone.has(origin))
						result[video ? "videos" : "photos"] += 1;
			}
		}
	}

	async #saveAlbums(
		albums: readonly PlannedAlbum[],
		result: SavedFromChats,
	): Promise<void> {
		for (const { albumId, profileId, person, photos, videos } of albums) {
			if (this.stopping) return;
			const before = this.#done;
			try {
				await this.#wait();
				const load = () => this.#api.content(albumId);
				const { albumName, content } = await load();
				const group = receivedAlbumGroup({
					album: { albumId, person, ownerProfileId: profileId },
					title: albumName,
				});
				const sources = albumSources(content).filter(
					({ origin }) => !this.#known.has(group.id, origin),
				);
				const missing = await this.#keep({
					...{ group, sources },
					fresh: async (left) => {
						const wanted = new Set(
							left.map(({ origin }) => origin),
						);
						return albumSources((await load()).content).filter(
							({ origin }) => wanted.has(origin),
						);
					},
				});
				result.failed += missing.length;
				if (missing.length < sources.length) result.albums += 1;
			} catch (error) {
				if (!this.#vault.open) throw error;
				console.error(error);
				result.failed += 1;
			}
			// It may have others than were counted.
			this.#done = before + photos + videos;
		}
	}

	/** Answers those that could not be saved, after a second try. */
	async #keep({
		group,
		sources,
		fresh,
	}: {
		group: VaultGroup;
		sources: readonly VaultSource[];
		fresh: (left: readonly VaultSource[]) => Promise<VaultSource[]>;
	}): Promise<VaultSource[]> {
		const missing = () =>
			sources.filter(({ origin }) => !this.#known.has(group.id, origin));
		const attempt = async (some: readonly VaultSource[]) => {
			// He can save something else in between, which goes first.
			while (this.#vault.busy) await this.#wait();
			const open = this.#vault.open;
			this.#group = group.id;
			try {
				const { bytes } = await this.#vault.keep(group, some);
				this.#bytes += bytes;
			} finally {
				this.#group = null;
			}
			return open;
		};
		await attempt(sources);
		// Locked in between, which is not the fault of the pictures.
		if (missing().length > 0 && !this.#vault.open) await attempt(missing());
		const left = missing();
		if (left.length > 0) {
			const again = await fresh(left).catch((error: unknown) => {
				console.error(error);
				return [];
			});
			if (again.length > 0) await attempt(again);
		}
		this.#done += sources.length;
		return missing();
	}

	/** A link runs out, and a file can be gone from the cache. */
	async #freshMessages(
		left: readonly VaultSource[],
		conversationId: string | null,
	): Promise<VaultSource[]> {
		if (conversationId === null) return [];
		const fresh: VaultSource[] = [];
		for (const { origin } of left) {
			if (this.stopping) break;
			await this.#wait();
			try {
				const { message } = await this.#api.message({
					...{ conversationId, messageId: origin },
				});
				const savable = savableMedia(message);
				if (savable === null) continue;
				const video = savable.media.type === "video";
				fresh.push({ origin, url: savable.url, video });
			} catch (error) {
				console.error(error);
			}
		}
		return fresh;
	}
}

const BITE = 10;

/** The same picture can lie with an old chat and in the cache. */
function withoutDoubles(media: readonly PlannedMedia[]): PlannedMedia[] {
	const seen = new Set<string>();
	return media.flatMap((one) => {
		const sources = one.sources.filter(({ origin }) => {
			const key = `${one.group.id} ${origin}`;
			if (seen.has(key)) return false;
			seen.add(key);
			return true;
		});
		return sources.length === 0 ? [] : [{ ...one, sources }];
	});
}
