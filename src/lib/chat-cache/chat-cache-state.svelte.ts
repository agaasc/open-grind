import { mayWork } from "#lib/keep-alive/allowed.ts";
import { ApiError, httpStatusOf } from "#lib/api/api-error.ts";
import { getConversations } from "#lib/api/messaging/conversations.ts";
import {
	ConversationUnavailableError,
	getConversationMessages,
} from "#lib/api/messaging/messages.ts";
import { now } from "#lib/util/clock.ts";
import {
	chatV1ConversationDeleteEventSchema,
	chatV1MessageSentEventSchema,
	stopListening,
	ws,
} from "#lib/ws.svelte.ts";
import type { Conversation } from "#lib/model/messaging/conversations.ts";
import type { ApiResponseMessage } from "#lib/model/messaging/messages.ts";
import { type ChatChange, onChatChange, wasDeletedHere } from "./changes";
import {
	type CachedChat,
	type CachedMessage,
	faceId,
	savedProfile,
	isSynced,
	mergeMessages,
	newCachedChat,
	savableMedia,
	toCachedMessage,
} from "./model";
import { readProfile } from "#lib/api/users/profiles.ts";
import type { Profile } from "#lib/model/users/profiles.ts";
import { profilePhotoAddress } from "#lib/util/media.ts";
import { takeKept } from "./kept";
import { Pacer } from "./pace";
import type { ChatCacheStore } from "./store";

const FULL_LISTING_EVERY_MS = 7 * 24 * 60 * 60 * 1000;
const PAGES_BETWEEN_SAVES = 5;
const SAVE_DELAY_MS = 2000;
const RELIST_DELAY_MS = 3000;
const RETRY_FIRST_MS = 60 * 1000;
const RETRY_MOST_MS = 60 * 60 * 1000;
const FAILURES_BEFORE_WAITING = 5;
const MEDIA_TRIES = 3;
const FACE_TRIES = 3;
const INFO_KEPT_MS = 30 * 24 * 60 * 60 * 1000;

export type ChatCachePhase =
	| "opening"
	| "finding"
	| "caching"
	| "profiles"
	| "waiting"
	| "paused"
	| "done";

class Interrupted extends Error {}

export class ChatCacheState {
	phase: ChatCachePhase = $state("opening");
	found = $state(0);
	cached = $state(0);
	/** Of how many chats the profile is saved as well as it can be. */
	profiles = $state(0);
	messageCount = $state(0);
	sizeBytes: number | null = $state(null);
	oldestAt: number | null = $state(null);
	updatedAt: number | null = $state(null);
	listed = $state(false);
	/** Moves whenever what can be searched has changed. */
	revision = $state(0);

	readonly ourProfileId: number;
	#store: ChatCacheStore;
	#pacer: Pacer;
	#visible: () => boolean;
	#media: () => boolean;
	#keepClosed: (chat: CachedChat) => Promise<void>;
	#keepRestored: (chat: CachedChat) => Promise<void>;
	// eslint-disable-next-line svelte/prefer-svelte-reactivity -- `revision` announces its changes
	#chats = new Map<string, CachedChat>();
	#listedAt: number | null = null;
	#paused: boolean;
	#destroyed = false;
	#loaded: Promise<void>;
	#run: Promise<void> | null = null;
	#runAgain = false;
	#generation = 0;
	/** No syncing, and with `#held` no writing, while a backup does it. */
	#standing = false;
	#held = false;
	#retryMs = RETRY_FIRST_MS;
	#timers = new Set<ReturnType<typeof setTimeout>>();
	#unsaved = new Set<string>();
	#saveScheduled = false;
	#skipped = new Set<string>();
	/** Chats that were looked for among those a backup brought. */
	#askedKept = new Set<string>();
	/** Chats whose profile photo could not be saved, until the next sync. */
	#facesMissed = new Set<string>();
	#stopNoting: () => void;
	#wsPromises: Promise<() => void>[] = [];

	constructor({
		ourProfileId,
		store,
		paused = false,
		pacer = new Pacer(),
		visible = mayWork,
		media = () => false,
		keepClosed = () => Promise.resolve(),
		keepRestored = () => Promise.resolve(),
	}: {
		ourProfileId: number;
		store: ChatCacheStore;
		paused?: boolean;
		pacer?: Pacer;
		visible?: () => boolean;
		/** Whether photos, videos and voice messages are saved too. */
		media?: () => boolean;
		/** Copies a chat that Grindr took away, before it goes here. */
		keepClosed?: (chat: CachedChat) => Promise<void>;
		/** Copies one of a backup that Grindr does not list any more. */
		keepRestored?: (chat: CachedChat) => Promise<void>;
	}) {
		this.ourProfileId = ourProfileId;
		this.#store = store;
		this.#paused = paused;
		this.#pacer = pacer;
		this.#visible = visible;
		this.#media = media;
		this.#keepClosed = keepClosed;
		this.#keepRestored = keepRestored;
		this.#stopNoting = onChatChange((change) => this.#note(change));
		this.#wsPromises.push(
			ws.on(
				"chat.v1.message_sent",
				chatV1MessageSentEventSchema,
				({ payload }) =>
					this.#note({ type: "message", message: payload }),
			),
			ws.on(
				"chat.v1.conversation.delete",
				chatV1ConversationDeleteEventSchema,
				({ payload }) => {
					for (const conversationId of payload.conversationIds)
						void this.#keepThenNote(conversationId);
				},
			),
		);
		this.#loaded = this.#open();
	}

	get chats(): CachedChat[] {
		void this.revision;
		return [...this.#chats.values()];
	}

	chat(id: string): CachedChat | undefined {
		return this.#chats.get(id);
	}

	get upToDate(): boolean {
		return this.phase === "done";
	}

	async destroy(): Promise<void> {
		if (this.#destroyed) return;
		this.#destroyed = true;
		this.#generation += 1;
		this.#stopNoting();
		for (const timer of this.#timers) clearTimeout(timer);
		this.#timers.clear();
		stopListening(this.#wsPromises);
		this.#wsPromises = [];
		await this.#run?.catch(() => {});
	}

	/** Brings the cache up to date, or carries on where it stopped. */
	async sync(): Promise<void> {
		if (this.#destroyed || this.#paused || !this.#visible()) return;
		if (this.#standing) return;
		if (this.#run) {
			this.#runAgain = true;
			return this.#run;
		}
		const generation = this.#generation;
		this.#run = this.#loaded
			.then(() => this.#sync(generation))
			.finally(() => {
				this.#run = null;
				if (!this.#runAgain) return;
				this.#runAgain = false;
				void this.sync();
			});
		return this.#run;
	}

	pause(): void {
		if (this.#paused) return;
		this.#paused = true;
		this.#generation += 1;
		this.phase = "paused";
	}

	resume(): void {
		if (!this.#paused) return;
		this.#paused = false;
		void this.sync();
	}

	/** After saving photos and videos was turned on or off. */
	recount(): void {
		this.#publish();
	}

	/** Stops until the next `sync()`, for when the app is being left. */
	suspend(): void {
		this.#generation += 1;
	}

	/** Deletes every cached chat. Pause first, or it starts over. */
	async clear(): Promise<void> {
		this.#generation += 1;
		await this.#run?.catch(() => {});
		await this.#loaded;
		this.#chats.clear();
		this.#unsaved.clear();
		this.#skipped.clear();
		this.#listedAt = null;
		this.listed = false;
		this.updatedAt = null;
		await this.#store.clear();
		this.#publish();
		await this.#measure();
	}

	async #open(): Promise<void> {
		try {
			const { chats, state } = await this.#store.load();
			if (this.#destroyed) return;
			for (const chat of chats) {
				if (!this.#chats.has(chat.id)) this.#chats.set(chat.id, chat);
			}
			this.#listedAt = state?.listedAt ?? null;
			this.updatedAt = state?.updatedAt ?? null;
			this.listed = this.#listedAt !== null;
		} catch (error) {
			console.error("Chat cache: could not open the saved chats", error);
		}
		this.#publish();
		if (this.#paused) this.phase = "paused";
		await this.#measure();
	}

	async #sync(generation: number): Promise<void> {
		try {
			await this.#findChats(generation);
			await this.#cacheMessages(generation);
			await this.#keepProfiles(generation);
			this.updatedAt = now();
			await this.#saveState();
			if (this.#skipped.size > 0) this.#waitAndRetry();
			else this.#finish();
		} catch (error) {
			if (error instanceof Interrupted) return;
			console.error(
				"Chat cache: could not bring the chats up to date",
				error,
			);
			this.#waitAndRetry();
		} finally {
			await this.#saveUnsaved();
			await this.#measure();
		}
	}

	#finish(): void {
		this.#retryMs = RETRY_FIRST_MS;
		this.phase = "done";
	}

	#waitAndRetry(): void {
		if (this.#destroyed || this.#paused) return;
		this.phase = "waiting";
		this.#after(this.#retryMs, () => void this.sync());
		this.#retryMs = Math.min(this.#retryMs * 2, RETRY_MOST_MS);
	}

	#check(generation: number): void {
		if (
			generation !== this.#generation ||
			this.#destroyed ||
			!this.#visible()
		)
			throw new Interrupted();
	}

	async #turn(generation: number): Promise<void> {
		await this.#pacer.next();
		this.#check(generation);
	}

	async #findChats(generation: number): Promise<void> {
		this.phase = "finding";
		const startedAt = now();
		const needsAll =
			this.#listedAt === null ||
			startedAt - this.#listedAt >= FULL_LISTING_EVERY_MS;
		// eslint-disable-next-line svelte/prefer-svelte-reactivity -- local to this listing
		const seen = new Set<string>();
		let page: number | null = 1;
		while (page !== null) {
			await this.#turn(generation);
			const result = await getConversations({ page });
			this.#check(generation);
			const changed = result.entries.map((entry) => {
				seen.add(entry.data.conversationId);
				return this.#noteListed(entry);
			});
			// Saved before their messages are, or closing the app now would lose
			// them: a later start stops listing at chats it already knows.
			await this.#saveUnsaved();
			this.#publish();
			const recent = result.entries.filter(({ data }) => !data.pinned);
			const nothingNew =
				recent.length > 0 && !changed.some((isNew) => isNew);
			if (!needsAll && nothingNew) return;
			page = result.nextPage;
		}
		await this.#dropUnlisted({ seen, startedAt });
		this.#listedAt = startedAt;
		this.listed = true;
		await this.#saveState();
	}

	#noteListed(entry: Conversation): boolean {
		const listed = newCachedChat(entry);
		const chat = this.#chats.get(listed.id);
		if (chat === undefined) {
			this.#chats.set(listed.id, listed);
			this.#unsaved.add(listed.id);
			return true;
		}
		const isNew = listed.lastActivity > chat.lastActivity;
		const renamed =
			listed.name !== chat.name || listed.photo !== chat.photo;
		chat.name = listed.name;
		chat.photo = listed.photo;
		chat.profileId = listed.profileId;
		chat.lastActivity = Math.max(chat.lastActivity, listed.lastActivity);
		const { restored } = chat;
		delete chat.restored;
		if (renamed || restored) this.#saveSoon(chat.id);
		return isNew;
	}

	async #dropUnlisted({
		seen,
		startedAt,
	}: {
		seen: ReadonlySet<string>;
		startedAt: number;
	}): Promise<void> {
		for (const chat of [...this.#chats.values()]) {
			if (seen.has(chat.id) || newestAt(chat) >= startedAt) continue;
			if (chat.restored) {
				// Only the backup had it, so a copy stays to read.
				try {
					await this.#keepRestored(chat);
				} catch (error) {
					console.error("Chat cache: could not keep a chat", error);
					continue;
				}
			}
			await this.#dropChat(chat.id);
		}
	}

	async #cacheMessages(generation: number): Promise<void> {
		this.phase = "caching";
		this.#skipped.clear();
		this.#facesMissed.clear();
		let failuresInARow = 0;
		for (
			let chat = this.#nextToCache();
			chat !== undefined;
			chat = this.#nextToCache()
		) {
			try {
				await this.#useKept({ chat, generation });
				if (!this.#isDone(chat))
					await this.#cacheChat({ chat, generation });
				failuresInARow = 0;
			} catch (error) {
				if (error instanceof Interrupted || stopsEverything(error))
					throw error;
				console.error("Chat cache: could not cache a chat", error);
				this.#skipped.add(chat.id);
				failuresInARow += 1;
				if (failuresInARow >= FAILURES_BEFORE_WAITING) throw error;
			}
			await this.#save(chat);
			this.#publish();
			await this.#measure();
		}
	}

	/** What a backup brought is not fetched a second time. */
	async #useKept({
		chat,
		generation,
	}: {
		chat: CachedChat;
		generation: number;
	}): Promise<void> {
		const media = this.#media();
		const whole = chat.complete && (!media || chat.media?.done === true);
		if (whole && !this.#needsProfile(chat)) return;
		if (this.#askedKept.has(chat.id)) return;
		this.#askedKept.add(chat.id);
		try {
			const kept = await this.#store.kept({ id: chat.id, media });
			this.#check(generation);
			if (kept !== null) takeKept({ chat, kept, media });
		} catch (error) {
			if (error instanceof Interrupted) {
				this.#askedKept.delete(chat.id);
				throw error;
			}
			console.error("Chat cache: could not use a saved chat", error);
		}
	}

	/**
	 * Stands still while a backup adds chats to the same files, and then goes on
	 * with what is there.
	 */
	async during<T>(work: () => Promise<T>): Promise<T> {
		this.#generation += 1;
		this.#standing = true;
		try {
			await this.#run?.catch(() => {});
			await this.#loaded;
			await this.#saveUnsaved();
			this.#held = true;
			return await work();
		} finally {
			await this.#readAgain();
			this.#held = false;
			this.#standing = false;
			this.#askedKept.clear();
			await this.#saveUnsaved();
			void this.sync();
		}
	}

	async #readAgain(): Promise<void> {
		try {
			const { chats } = await this.#store.load();
			for (const chat of chats) {
				const before = this.#chats.get(chat.id);
				// What arrived meanwhile is only here.
				if (before !== undefined)
					chat.messages = mergeMessages({
						cached: chat.messages,
						incoming: before.messages,
					});
				this.#chats.set(chat.id, chat);
			}
		} catch (error) {
			console.error("Chat cache: could not open the saved chats", error);
		}
		this.#publish();
		await this.#measure();
	}

	/**
	 * His photo and his profile, also for chats that were done long ago. One
	 * after another, because Grindr has no request for many whole profiles.
	 */
	async #keepProfiles(generation: number): Promise<void> {
		if (![...this.#chats.values()].some((chat) => this.#needsProfile(chat)))
			return;
		this.phase = "profiles";
		for (
			let chat = this.#nextProfile();
			chat !== undefined;
			chat = this.#nextProfile()
		) {
			await this.#useKept({ chat, generation });
			if (this.#needsInfo(chat)) {
				await this.#turn(generation);
				await this.#keepInfo(chat);
			} else {
				await this.#pacer.brief();
				this.#check(generation);
			}
			await this.#keepFace(chat);
			await this.#save(chat);
			this.#publish();
		}
	}

	#nextProfile(): CachedChat | undefined {
		let next: CachedChat | undefined;
		for (const chat of this.#chats.values()) {
			if (this.#facesMissed.has(chat.id) || !this.#needsProfile(chat))
				continue;
			if (next === undefined || chat.lastActivity > next.lastActivity)
				next = chat;
		}
		return next;
	}

	#needsProfile(chat: CachedChat): boolean {
		return this.#needsInfo(chat) || this.#needsFace(chat);
	}

	/** Once, and again after a while for those he still writes with. */
	#needsInfo({ profileId, info, lastActivity }: CachedChat): boolean {
		return (
			profileId !== null &&
			(info === undefined ||
				(lastActivity > info.at && now() - info.at > INFO_KEPT_MS))
		);
	}

	#needsFace({ photo, face, faceMissed }: CachedChat): boolean {
		return (
			photo !== null &&
			photo !== face &&
			!(faceMissed?.photo === photo && faceMissed.times >= FACE_TRIES)
		);
	}

	async #keepInfo(chat: CachedChat): Promise<void> {
		if (chat.profileId === null) return;
		let profile: Profile | null;
		try {
			profile = await readProfile(chat.profileId);
		} catch (error) {
			if (stopsEverything(error)) throw error;
			console.error("Chat cache: could not read a profile", error);
			profile = null;
		}
		// The last one stays when there is none to see any more.
		chat.info = {
			at: now(),
			profile:
				profile === null
					? (chat.info?.profile ?? null)
					: savedProfile(profile),
		};
		// The chat may have named a photo that he replaced since.
		chat.photo = profile?.medias[0]?.mediaHash ?? chat.photo;
	}

	/** A photo he took down stays saved until he has another. */
	async #keepFace(chat: CachedChat): Promise<void> {
		const { photo, face, faceMissed } = chat;
		if (photo === null || !this.#needsFace(chat)) return;
		try {
			await this.#store.keepMedia({
				id: faceId(photo),
				url: profilePhotoAddress({ mediaHash: photo, size: "thumb" }),
				video: false,
			});
			chat.face = photo;
			delete chat.faceMissed;
			const gone = this.#chats.has(chat.id) ? face : photo;
			if (gone !== undefined)
				await this.#store.removeMedia([faceId(gone)]);
		} catch (error) {
			console.error("Chat cache: could not save a profile photo", error);
			const before = faceMissed?.photo === photo ? faceMissed.times : 0;
			chat.faceMissed = { photo, times: before + 1 };
			this.#facesMissed.add(chat.id);
		}
	}

	#isDone(chat: CachedChat): boolean {
		return isSynced(chat) && (!this.#media() || chat.media?.done === true);
	}

	#nextToCache(): CachedChat | undefined {
		let next: CachedChat | undefined;
		for (const chat of this.#chats.values()) {
			if (this.#isDone(chat) || this.#skipped.has(chat.id)) continue;
			if (next === undefined || chat.lastActivity > next.lastActivity)
				next = chat;
		}
		return next;
	}

	async #cacheChat({
		chat,
		generation,
	}: {
		chat: CachedChat;
		generation: number;
	}): Promise<void> {
		const target = chat.lastActivity;
		if (this.#media() && chat.media?.done !== true) {
			// Only a page fresh from Grindr has links that work, so the chat is
			// read once more from its newest message. What it has stays.
			if (chat.media === undefined || chat.complete) {
				chat.headAt = null;
				chat.olderKey = null;
				chat.complete = false;
			}
			chat.media ??= { done: false, missed: 0, tries: 0 };
		}
		try {
			await this.#cacheNewest({ chat, generation });
			await this.#cacheOlder({ chat, generation });
		} catch (error) {
			if (!isGone(error)) throw error;
			chat.complete = true;
			if (chat.media) chat.media.missed = 0;
		}
		if (this.#media() && chat.media) {
			const { done, missed, tries } = chat.media;
			// A photo of a chat that was done gets one more reading.
			const tried = done ? MEDIA_TRIES - 1 : tries + 1;
			chat.media = {
				done: missed === 0 || (!done && tried >= MEDIA_TRIES),
				missed: 0,
				tries: tried,
			};
			if (!chat.media.done) this.#skipped.add(chat.id);
		}
		chat.syncedTo = Math.max(chat.syncedTo, target);
	}

	/**
	 * Reads back to what the last sync had. The pages join the cache together,
	 * so a stop halfway never leaves a hole that looks filled.
	 */
	async #cacheNewest({
		chat,
		generation,
	}: {
		chat: CachedChat;
		generation: number;
	}): Promise<void> {
		const fetched: CachedMessage[] = [];
		let pageKey: string | undefined;
		for (;;) {
			const page = await this.#page({ chat, generation, pageKey });
			fetched.push(...page);
			const oldest = page.at(-1);
			const { headAt } = chat;
			if (oldest === undefined || headAt === null || oldest.at <= headAt)
				break;
			pageKey = oldest.id;
		}
		const firstTime = chat.headAt === null;
		chat.messages = mergeMessages({
			cached: chat.messages,
			incoming: fetched,
		});
		chat.headAt = fetched.reduce(
			(newest, { at }) => Math.max(newest, at),
			chat.headAt ?? 0,
		);
		if (firstTime) {
			chat.olderKey = fetched.at(-1)?.id ?? null;
			chat.complete = chat.olderKey === null;
		}
		this.#publish();
	}

	async #cacheOlder({
		chat,
		generation,
	}: {
		chat: CachedChat;
		generation: number;
	}): Promise<void> {
		for (let pages = 1; !chat.complete; pages++) {
			const pageKey = chat.olderKey ?? undefined;
			const page = await this.#page({ chat, generation, pageKey });
			const oldest = page.at(-1);
			if (oldest === undefined || oldest.id === pageKey) {
				chat.complete = true;
				return;
			}
			chat.messages = mergeMessages({
				cached: chat.messages,
				incoming: page,
			});
			chat.olderKey = oldest.id;
			this.#publish();
			if (pages % PAGES_BETWEEN_SAVES === 0) await this.#save(chat);
			else this.#unsaved.add(chat.id);
		}
	}

	async #page({
		chat,
		generation,
		pageKey,
	}: {
		chat: CachedChat;
		generation: number;
		pageKey: string | undefined;
	}): Promise<CachedMessage[]> {
		await this.#turn(generation);
		const { messages } = await getConversationMessages({
			conversationId: chat.id,
			pageKey,
		});
		this.#check(generation);
		const page: CachedMessage[] = [];
		for (const message of messages) {
			const cached = toCachedMessage({
				message,
				ourProfileId: this.ourProfileId,
			});
			const savable = this.#media() ? savableMedia(message) : null;
			if (savable !== null) {
				const { url, media } = savable;
				try {
					await this.#store.keepMedia({
						id: message.messageId,
						url,
						video: media.type !== "photo",
					});
					cached.media = media;
				} catch (error) {
					console.error("Chat cache: could not save a photo", error);
					if (chat.media) chat.media.missed += 1;
				}
				this.#check(generation);
			}
			page.push(cached);
		}
		return page;
	}

	/** Grindr took it away, as when someone blocks. A copy stays to read. */
	async #keepThenNote(conversationId: string): Promise<void> {
		await this.#loaded;
		const chat = this.#chats.get(conversationId);
		if (
			chat !== undefined &&
			chat.messages.length > 0 &&
			!wasDeletedHere(conversationId)
		) {
			await this.#save(chat);
			await this.#keepClosed(chat).catch((error: unknown) =>
				console.error("Chat cache: could not keep a chat", error),
			);
		}
		this.#note({ type: "chatDeleted", conversationId });
	}

	#dropMedia(messages: readonly CachedMessage[], face?: string): void {
		const ids = messages.flatMap(({ id, media }) => (media ? [id] : []));
		if (face !== undefined) ids.push(faceId(face));
		if (ids.length === 0) return;
		this.#store
			.removeMedia(ids)
			.catch((error: unknown) =>
				console.error("Chat cache: could not remove a photo", error),
			);
	}

	#note(change: ChatChange): void {
		if (this.#destroyed) return;
		switch (change.type) {
			case "message":
				this.#noteMessage(change.message);
				break;
			case "messageUnsent":
				this.#editMessage(change, takenBack);
				break;
			case "messageDeleted":
				this.#editMessage(change, () => null);
				break;
			case "chatDeleted":
				void this.#dropChat(change.conversationId).then(() =>
					this.#publish(),
				);
				break;
			case "readerBusy":
				this.#pacer.hold();
				break;
		}
	}

	#noteMessage(message: ApiResponseMessage): void {
		const { conversationId } = message;
		if (message.type === "Retract") {
			this.#editMessage(
				{ conversationId, messageId: message.body.targetMessageId },
				takenBack,
			);
			return;
		}
		const chat = this.#chats.get(conversationId);
		if (chat === undefined) {
			this.#after(RELIST_DELAY_MS, () => void this.sync());
			return;
		}
		chat.messages = mergeMessages({
			cached: chat.messages,
			incoming: [
				toCachedMessage({ message, ourProfileId: this.ourProfileId }),
			],
		});
		// `lastActivity` is left alone on purpose: the next listing then reads
		// this chat back to `headAt`, which finds messages missed in between.
		this.updatedAt = now();
		this.#saveSoon(chat.id);
		this.#publish();
	}

	#editMessage(
		{
			conversationId,
			messageId,
		}: { conversationId: string; messageId: string },
		edit: (message: CachedMessage) => CachedMessage | null,
	): void {
		const chat = this.#chats.get(conversationId);
		if (!chat?.messages.some(({ id }) => id === messageId)) return;
		chat.messages = chat.messages.flatMap((message) => {
			if (message.id !== messageId) return [message];
			const edited = edit(message);
			if (edited?.media === undefined) this.#dropMedia([message]);
			return edited === null ? [] : [edited];
		});
		this.#saveSoon(conversationId);
		this.#publish();
	}

	async #dropChat(id: string): Promise<void> {
		const chat = this.#chats.get(id);
		if (chat === undefined) return;
		this.#chats.delete(id);
		this.#dropMedia(chat.messages, chat.face);
		this.#unsaved.delete(id);
		try {
			await this.#store.removeChat(id);
		} catch (error) {
			console.error("Chat cache: could not remove a chat", error);
		}
	}

	#saveSoon(id: string): void {
		this.#unsaved.add(id);
		if (this.#saveScheduled) return;
		this.#saveScheduled = true;
		this.#after(SAVE_DELAY_MS, () => {
			this.#saveScheduled = false;
			void this.#saveUnsaved().then(() => this.#measure());
		});
	}

	async #saveUnsaved(): Promise<void> {
		if (this.#held) return;
		for (const id of [...this.#unsaved]) {
			const chat = this.#chats.get(id);
			if (chat) await this.#save(chat);
			else this.#unsaved.delete(id);
		}
	}

	async #save(chat: CachedChat): Promise<void> {
		if (this.#chats.get(chat.id) !== chat) return;
		if (this.#held) {
			this.#unsaved.add(chat.id);
			return;
		}
		this.#unsaved.delete(chat.id);
		try {
			await this.#store.saveChat(chat);
		} catch (error) {
			console.error("Chat cache: could not save a chat", error);
		}
	}

	async #saveState(): Promise<void> {
		try {
			await this.#store.saveState({
				kind: "state",
				listedAt: this.#listedAt,
				updatedAt: this.updatedAt,
			});
		} catch (error) {
			console.error("Chat cache: could not save its state", error);
		}
	}

	async #measure(): Promise<void> {
		try {
			this.sizeBytes = await this.#store.size();
		} catch (error) {
			console.error("Chat cache: could not measure its size", error);
		}
	}

	#publish(): void {
		let cached = 0;
		let profiles = 0;
		let messages = 0;
		let oldest = Number.POSITIVE_INFINITY;
		for (const chat of this.#chats.values()) {
			if (this.#isDone(chat)) cached += 1;
			if (!this.#needsProfile(chat)) profiles += 1;
			messages += chat.messages.length;
			oldest = Math.min(oldest, chat.messages.at(-1)?.at ?? oldest);
		}
		this.found = this.#chats.size;
		this.cached = cached;
		this.profiles = profiles;
		this.messageCount = messages;
		this.oldestAt = Number.isFinite(oldest) ? oldest : null;
		this.revision += 1;
	}

	#after(ms: number, act: () => void): void {
		if (this.#destroyed) return;
		const timer = setTimeout(() => {
			this.#timers.delete(timer);
			act();
		}, ms);
		this.#timers.add(timer);
	}
}

export function newestAt(chat: CachedChat): number {
	return Math.max(chat.lastActivity, chat.messages[0]?.at ?? 0);
}

function takenBack({ media: _, ...message }: CachedMessage): CachedMessage {
	return { ...message, text: null, unsent: true };
}

function isGone(error: unknown): boolean {
	if (error instanceof ConversationUnavailableError) return true;
	const status = httpStatusOf(error);
	return status === 403 || status === 404;
}

/** Trouble with the connection or the account, not with one chat. */
function stopsEverything(error: unknown): boolean {
	return (
		error instanceof ApiError &&
		(error.retryable ||
			error.kind === "RateLimited" ||
			error.kind === "NotSignedIn" ||
			error.kind === "SessionCleared" ||
			error.kind === "Banned")
	);
}
