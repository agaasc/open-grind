import { SvelteSet } from "svelte/reactivity";

import {
	getAlbumShares,
	shareAlbum,
	unshareAlbum,
} from "#lib/api/messaging/albums.ts";
import { albumShares } from "#lib/chat/album-shares.svelte.ts";
import type { AlbumExpirationType } from "#lib/model/messaging/albums.ts";
import { Generation } from "#lib/util/generation.ts";

export class AlbumShareActions {
	#resolved = new SvelteSet<number>();
	#generation = new Generation();

	isResolved(albumId: number): boolean {
		return this.#resolved.has(albumId);
	}

	async load({ albumIds }: { albumIds: number[] }): Promise<void> {
		const generation = this.#generation.next();
		this.#resolved.clear();
		await Promise.all(
			albumIds.map(async (albumId) => {
				let profileIds: number[] = [];
				try {
					({ profileIds } = await getAlbumShares(albumId));
				} catch (err) {
					console.error(err);
				}
				if (this.#generation.isStale(generation)) return;
				albumShares.record({ albumId, profileIds });
				this.#resolved.add(albumId);
			}),
		);
	}

	async update({
		albumId,
		profileId,
		shared,
		limit = "INDEFINITE",
	}: {
		albumId: number;
		profileId: number;
		shared: boolean;
		/** How long he can open it. */
		limit?: AlbumExpirationType;
	}): Promise<void> {
		const wasShared =
			albumShares.isSharedWith({ albumId, profileId }) ?? false;
		albumShares.set({ albumId, profileId, shared });
		try {
			if (shared)
				await shareAlbum({
					...{ albumId, profileIds: [profileId] },
					expirationType: limit,
				});
			else await unshareAlbum({ albumId, profileIds: [profileId] });
		} catch (err) {
			albumShares.set({ albumId, profileId, shared: wasShared });
			throw err;
		}
	}
}
