import { extra } from "#lib/extras/extras.svelte.ts";
import { SvelteMap, SvelteSet } from "svelte/reactivity";

import { registerAccountCache } from "#lib/api/account-caches.ts";
import { getAlbumsSharedBy } from "#lib/api/messaging/albums.ts";
import type { SharedAlbum } from "#lib/model/messaging/albums.ts";

/** What others share with us, as Grindr lists it. */
class SharedWithUs {
	#albums = new SvelteMap<number, SharedAlbum[]>();
	/** Given back by us, so the messages about them open nothing. */
	#left = new SvelteSet<number>();

	/** Those that can be opened now. */
	by(profileId: number): SharedAlbum[] {
		if (!extra("albumsTab")) return [];
		return (this.#albums.get(profileId) ?? []).filter(
			({ albumViewable }) => albumViewable,
		);
	}

	/** The limit he chose, undefined when Grindr did not say. */
	limitOf({ albumId, profileId }: { albumId: number; profileId: number }) {
		return (
			this.#albums
				.get(profileId)
				?.find((album) => album.albumId === albumId)?.expirationType ??
			undefined
		);
	}

	async load(profileId: number): Promise<void> {
		const albums = await getAlbumsSharedBy(profileId);
		this.#albums.set(profileId, albums);
		// He shared it again, or it was never gone.
		for (const { albumId, albumViewable } of albums)
			if (albumViewable) this.#left.delete(albumId);
	}

	leave(albumId: number): void {
		this.#left.add(albumId);
	}

	hasLeft(albumId: number): boolean {
		return extra("albumsTab") && this.#left.has(albumId);
	}

	clear(): void {
		this.#albums.clear();
		this.#left.clear();
	}
}

export const sharedWithUs = new SharedWithUs();

registerAccountCache({ reset: () => sharedWithUs.clear() });
