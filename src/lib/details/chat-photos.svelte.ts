import { getConversationMessages } from "#lib/api/messaging/messages.ts";
import { conversationIdFor } from "#lib/chat/conversation-id.ts";
import { mediaOf } from "#lib/vault/chat-saver.svelte.ts";

export type ChatPhoto = { origin: string; url: string };

const PAGE_PAUSE_MS = 700;
const PAGES_AT_ONCE = 5;
const ENOUGH = 9;

/**
 * The photos he sent, newest first, as far as he let them be kept. One page of
 * the chat after another, and only so many until more are asked for.
 */
export class ChatPhotos {
	photos = $state.raw<ChatPhoto[]>([]);
	loading = $state(false);
	failed = $state(false);
	/** The chat is read to its start. */
	done = $state(false);
	#pageKey: string | undefined;
	#stopped = false;
	readonly #profileId: number;
	readonly #conversationId: string;
	readonly #wait: () => Promise<void>;

	constructor({
		profileId,
		ourProfileId,
		wait = () => new Promise((next) => setTimeout(next, PAGE_PAUSE_MS)),
	}: {
		profileId: number;
		ourProfileId: number;
		wait?: () => Promise<void>;
	}) {
		this.#profileId = profileId;
		this.#conversationId = conversationIdFor({ profileId, ourProfileId });
		this.#wait = wait;
	}

	stop(): void {
		this.#stopped = true;
	}

	async more(): Promise<void> {
		if (this.loading || this.done || this.#stopped) return;
		this.loading = true;
		this.failed = false;
		const before = this.photos.length;
		try {
			for (let page = 0; page < PAGES_AT_ONCE; page++) {
				if (page > 0) await this.#wait();
				if (this.#stopped) return;
				const { messages } = await getConversationMessages({
					conversationId: this.#conversationId,
					pageKey: this.#pageKey,
				});
				const oldest = messages.at(-1)?.messageId;
				if (oldest === undefined || oldest === this.#pageKey) {
					this.done = true;
					return;
				}
				this.#pageKey = oldest;
				const { photos } = mediaOf({
					messages,
					profileId: this.#profileId,
				});
				const known = new Set(this.photos.map(({ origin }) => origin));
				this.photos = [
					...this.photos,
					...photos.sources
						.toReversed()
						.filter(({ origin }) => !known.has(origin)),
				];
				if (this.photos.length - before >= ENOUGH) return;
			}
		} catch (error) {
			console.error("Could not read the photos of a chat", error);
			this.failed = true;
		} finally {
			this.loading = false;
		}
	}
}
