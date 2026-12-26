import { SvelteMap } from "svelte/reactivity";

import { registerAccountCache } from "#lib/api/account-caches.ts";
import { getAlbumsSharedBy } from "#lib/api/messaging/albums.ts";
import type { SharedAlbum } from "#lib/model/messaging/albums.ts";

/** What others share with us, as Grindr lists it. */
class SharedWithUs {
	#albums = new SvelteMap<number, SharedAlbum[]>();

	/** Those that can be opened now. */
	by(profileId: number): SharedAlbum[] {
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
		this.#albums.set(profileId, await getAlbumsSharedBy(profileId));
	}

	clear(): void {
		this.#albums.clear();
	}
}

export const sharedWithUs = new SharedWithUs();

registerAccountCache({ reset: () => sharedWithUs.clear() });
