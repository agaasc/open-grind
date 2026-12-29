import { SvelteSet } from "svelte/reactivity";

import { registerAccountCache } from "#lib/api/account-caches.ts";
import { getAlbumFeed } from "#lib/api/messaging/albums.ts";
import type {
	AlbumFeedFilters,
	FeedAlbum,
} from "#lib/model/messaging/albums.ts";
import { askToLeave } from "./leave-album";
import { Generation } from "#lib/util/generation.ts";

const FRESH_MS = 5 * 60 * 1000;
const NO_FILTERS: AlbumFeedFilters & { onlyNew: boolean } = {
	...{ onlyNew: false, isFavorite: false, isOnline: false },
	onlyVideo: false,
};

/** All albums that others share with us, for their page in the inbox. */
export class AlbumFeed {
	/** The inbox shows this page and not the chats. */
	shown = $state(false);
	/** Where the page was left, for the way back from a profile. */
	scrollY = 0;
	loading = $state(false);
	error: unknown = $state.raw(null);
	filters = $state.raw(NO_FILTERS);
	/** Null until Grindr answered once. */
	#albums: FeedAlbum[] | null = $state.raw(null);
	/** Without any filter, since only then every new one is in there. */
	#fresh = $state(0);
	#loadedAt = 0;
	readonly #opened = new SvelteSet<number>();
	readonly #generation = new Generation();

	readonly albums = $derived(
		(this.#albums ?? []).filter(
			(album) => !this.filters.onlyNew || this.isNew(album),
		),
	);
	readonly loaded = $derived(this.#albums !== null);
	readonly newCount = $derived(this.#fresh);
	readonly filtered = $derived(Object.values(this.filters).some(Boolean));

	isNew({ albumId, hasUnseenContent }: FeedAlbum): boolean {
		return hasUnseenContent && !this.#opened.has(albumId);
	}

	setFilters(change: Partial<typeof NO_FILTERS>): void {
		this.filters = { ...this.filters, ...change };
		this.scrollY = 0;
		const [only] = Object.keys(change);
		if (only !== "onlyNew") void this.load();
	}

	clearFilters(): void {
		this.filters = NO_FILTERS;
		void this.load();
	}

	/** Quietly, to say how many are new. */
	async check(): Promise<void> {
		if (this.loading || Date.now() - this.#loadedAt < FRESH_MS) return;
		await this.load();
	}

	async load(): Promise<void> {
		const generation = this.#generation.next();
		const { onlyNew: _, ...filters } = this.filters;
		this.loading = true;
		this.error = null;
		// Also after a failure, so that opening the inbox never repeats it.
		this.#loadedAt = Date.now();
		try {
			const albums = await getAlbumFeed(filters);
			if (this.#generation.isStale(generation)) return;
			for (const { albumId, hasUnseenContent } of albums)
				if (!hasUnseenContent) this.#opened.delete(albumId);
			this.#albums = albums;
			if (!Object.values(filters).some(Boolean)) this.#count();
		} catch (error) {
			if (this.#generation.isStale(generation)) return;
			console.error(error);
			this.error = error;
		} finally {
			if (!this.#generation.isStale(generation)) this.loading = false;
		}
	}

	#count(): void {
		this.#fresh = (this.#albums ?? []).filter((album) =>
			this.isNew(album),
		).length;
	}

	opened(album: FeedAlbum): void {
		if (!this.isNew(album)) return;
		this.#opened.add(album.albumId);
		this.#fresh = Math.max(0, this.#fresh - 1);
	}

	/** Takes away our access to these, one after the other. */
	async leave({
		albumIds,
		ourProfileId,
		wait = () => new Promise((resolve) => setTimeout(resolve, 700)),
		onProgress,
	}: {
		albumIds: readonly number[];
		ourProfileId: number;
		wait?: () => Promise<void>;
		onProgress?: (done: number) => void;
	}): Promise<{ removed: number; failed: number; error: unknown }> {
		const accepted = new Set<number>();
		let error: unknown = null;
		for (const [done, albumId] of albumIds.entries()) {
			onProgress?.(done);
			if (done > 0) await wait();
			try {
				await askToLeave({ albumId, ourProfileId });
				accepted.add(albumId);
			} catch (refusal) {
				error = refusal;
			}
		}
		if (accepted.size > 0) {
			await wait();
			await this.load();
			// Not every page has all of them, so only what is there counts.
			for (const { albumId, albumViewable } of this.#albums ?? [])
				if (this.error === null && albumViewable)
					accepted.delete(albumId);
			if (this.error !== null)
				this.#albums = (this.#albums ?? []).filter(
					({ albumId }) => !accepted.has(albumId),
				);
		}
		return {
			removed: accepted.size,
			failed: albumIds.length - accepted.size,
			error,
		};
	}

	reset(): void {
		this.#generation.next();
		this.shown = false;
		this.scrollY = 0;
		this.loading = false;
		this.error = null;
		this.filters = NO_FILTERS;
		this.#albums = null;
		this.#fresh = 0;
		this.#loadedAt = 0;
		this.#opened.clear();
	}
}

export const albumFeed = new AlbumFeed();

registerAccountCache({ reset: () => albumFeed.reset() });
