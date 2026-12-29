import { extra } from "#lib/extras/extras.svelte.ts";
import { SvelteSet } from "svelte/reactivity";

import { registerAccountCache } from "#lib/api/account-caches.ts";
import { signedInProfileIdSnapshot } from "#lib/api/current-session.ts";
import { getBlockedUsers } from "#lib/api/browse/blocks.ts";
import { onProfileLoad } from "#lib/api/users/profile-loads.ts";
import {
	BlockedProfileError,
	getProfiles,
	isUnviewableProfileError,
	refreshProfile,
} from "#lib/api/users/profiles.ts";
import { chatCache } from "#lib/chat-cache/chat-cache.svelte.ts";
import type { CachedChat } from "#lib/chat-cache/model.ts";
import { oldChats } from "#lib/old-chats/old-chats.svelte.ts";
import { savedProfiles } from "#lib/saved-profiles/saved-profiles.svelte.ts";
import { Generation } from "#lib/util/generation.ts";
import { noteFromChat } from "./keep-closed";

export type BlockedBy = "us" | "them";

const PEOPLE_PER_REQUEST = 30;
const PAUSE_MS = 700;
/** Asked one by one, so not everyone at once. The next time asks the rest. */
const MOST_ASKED = 40;
const CHECK_EVERY_MS = 10 * 60 * 1000;

const pause = () => new Promise((next) => setTimeout(next, PAUSE_MS));

/** Chats with people who blocked us or whom we blocked, from this device. */
export class BlockedChats {
	/** Which of them the inbox shows, null for the normal inbox. */
	#choice: BlockedBy | null = $state(null);
	checking = $state(false);
	error: unknown = $state.raw(null);
	#ours = new SvelteSet<number>();
	#theirs = new SvelteSet<number>();
	#asked = new Set<number>();
	#checkedAt = 0;
	#generation = new Generation();

	get choice(): BlockedBy | null {
		return extra("gone") ? this.#choice : null;
	}
	set choice(choice) {
		this.#choice = choice;
	}

	choose(choice: BlockedBy | null): void {
		this.choice = choice;
		const ourProfileId = signedInProfileIdSnapshot();
		if (choice !== null && ourProfileId !== null)
			void this.check(ourProfileId);
	}

	reset(): void {
		this.#generation.next();
		this.choice = null;
		this.checking = false;
		this.error = null;
		this.#ours.clear();
		this.#theirs.clear();
		this.#asked.clear();
		this.#checkedAt = 0;
	}

	/** Grindr shows him, so he does not block us any more. */
	opened(profileId: number): void {
		this.#theirs.delete(profileId);
	}

	#isBlocked(profileId: number, by: BlockedBy): boolean {
		const saved = savedProfiles.of(profileId);
		if (by === "us")
			return this.#ours.has(profileId) || Boolean(saved?.blockedAt);
		return (
			!this.#isBlocked(profileId, "us") &&
			(this.#theirs.has(profileId) || Boolean(saved?.gone?.blocked))
		);
	}

	/** The kept copy counts, the cache has only those Grindr still lists. */
	#everyone(ourProfileId: number): CachedChat[] {
		const chats = new Map(
			[
				...(chatCache()?.chats ?? []),
				...(oldChats.account(ourProfileId)?.chats ?? []),
			].map((chat) => [chat.id, chat]),
		);
		return [...chats.values()].filter(
			({ messages }) => messages.length > 0,
		);
	}

	/** The newest first. */
	list(by: BlockedBy, ourProfileId: number): CachedChat[] {
		return this.#everyone(ourProfileId)
			.filter(
				({ profileId }) =>
					profileId !== null && this.#isBlocked(profileId, by),
			)
			.sort(
				(a, b) => (b.messages[0]?.at ?? 0) - (a.messages[0]?.at ?? 0),
			);
	}

	async check(ourProfileId: number): Promise<void> {
		const generation = this.#generation.next();
		const stale = () => this.#generation.isStale(generation);
		this.checking = true;
		this.error = null;
		try {
			await oldChats.load();
			const blocked = await getBlockedUsers();
			if (stale()) return;
			this.#ours.clear();
			for (const { profileId } of blocked) this.#ours.add(profileId);
			await this.#keepCopies("us", ourProfileId, stale);
			if (stale() || Date.now() - this.#checkedAt < CHECK_EVERY_MS)
				return;
			await this.#findWhoBlockedUs(ourProfileId, stale);
			if (stale()) return;
			await this.#keepCopies("them", ourProfileId, stale);
			this.#checkedAt = Date.now();
		} catch (error) {
			if (stale()) return;
			console.error(error);
			this.error = error;
		} finally {
			if (!stale()) this.checking = false;
		}
	}

	/** Grindr leaves them out of a list of profiles, but does not say why. */
	async #findWhoBlockedUs(
		ourProfileId: number,
		stale: () => boolean,
	): Promise<void> {
		const chats = this.#everyone(ourProfileId).filter(
			({ profileId }) =>
				profileId !== null &&
				!this.#asked.has(profileId) &&
				!this.#isBlocked(profileId, "us") &&
				!this.#isBlocked(profileId, "them"),
		);
		const missing: CachedChat[] = [];
		for (let at = 0; at < chats.length; at += PEOPLE_PER_REQUEST) {
			const some = chats.slice(at, at + PEOPLE_PER_REQUEST);
			const found = new Set(
				(
					await getProfiles(
						some.flatMap((chat) => chat.profileId ?? []),
					)
				)
					// A stand-in for someone it does not show has nothing.
					.filter(({ displayName, medias }) =>
						Boolean(
							(displayName && !/^[34]$/.test(displayName)) ||
							medias?.length,
						),
					)
					.map(({ profileId }) => profileId),
			);
			if (stale()) return;
			missing.push(
				...some.filter((chat) => !found.has(chat.profileId ?? -1)),
			);
			await pause();
		}
		for (const chat of missing.slice(0, MOST_ASKED)) {
			const { profileId } = chat;
			if (stale() || profileId === null) return;
			noteFromChat(chat);
			try {
				await refreshProfile(profileId);
			} catch (error) {
				if (!isUnviewableProfileError(error)) throw error;
				if (error instanceof BlockedProfileError && !error.blockedByUs)
					this.#theirs.add(profileId);
			}
			this.#asked.add(profileId);
			await pause();
		}
	}

	/** Only a copy can be read, Grindr does not open these chats. */
	async #keepCopies(
		by: BlockedBy,
		account: number,
		stale: () => boolean,
	): Promise<void> {
		const kept = new Set(
			oldChats.account(account)?.chats.map(({ id }) => id) ?? [],
		);
		for (const chat of this.list(by, account)) {
			if (stale()) return;
			if (kept.has(chat.id)) continue;
			noteFromChat(chat);
			await oldChats.take({
				...{ account, name: "", media: true, chat: chat.id },
			});
		}
	}
}

export const blockedChats = new BlockedChats();

onProfileLoad(({ profileId }) => blockedChats.opened(profileId));
registerAccountCache({ reset: () => blockedChats.reset() });
