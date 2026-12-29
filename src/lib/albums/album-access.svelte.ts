import { extra } from "#lib/extras/extras.svelte.ts";
import { registerAccountCache } from "#lib/api/account-caches.ts";
import {
	getAlbumShares,
	getMyAlbums,
	unshareAlbum,
} from "#lib/api/messaging/albums.ts";
import { albumShares } from "#lib/chat/album-shares.svelte.ts";
import { Generation } from "#lib/util/generation.ts";

type OwnAlbum = { albumId: number; albumName: string | null };

const PEOPLE_PER_REQUEST = 50;

/** Who can open which of the own albums at the moment, for the inbox. */
export class AlbumAccess {
	/** Whether the inbox shows only them. */
	#on = $state(false);
	loading = $state(false);
	error: unknown = $state.raw(null);
	albums: OwnAlbum[] = $state.raw([]);
	#generation = new Generation();

	get on(): boolean {
		return this.#on && extra("albumAccess");
	}
	set on(on) {
		this.#on = on;
	}

	toggle(on: boolean): void {
		this.on = on;
		if (on) void this.load();
	}

	reset(): void {
		this.#generation.next();
		this.on = false;
		this.loading = false;
		this.error = null;
		this.albums = [];
	}

	/** Asks Grindr, since access ends without a word to the app. */
	async load(): Promise<void> {
		const generation = this.#generation.next();
		this.loading = true;
		this.error = null;
		try {
			const { albums } = await getMyAlbums();
			for (const { albumId } of albums) {
				const { profileIds } = await getAlbumShares(albumId);
				if (this.#generation.isStale(generation)) return;
				albumShares.record({ albumId, profileIds });
			}
			if (this.#generation.isStale(generation)) return;
			this.albums = albums.map(({ albumId, albumName }) => ({
				...{ albumId, albumName },
			}));
		} catch (error) {
			if (this.#generation.isStale(generation)) return;
			console.error(error);
			this.error = error;
		} finally {
			if (!this.#generation.isStale(generation)) this.loading = false;
		}
	}

	seenBy(profileId: number | undefined): OwnAlbum[] {
		if (profileId === undefined) return [];
		return this.albums.filter(({ albumId }) =>
			albumShares.isSharedWith({ albumId, profileId }),
		);
	}

	get people(): number[] {
		return [
			...new Set(
				this.albums.flatMap(({ albumId }) =>
					albumShares.profilesOf(albumId),
				),
			),
		];
	}

	/** Takes all albums back from these people. */
	async stop(profileIds: readonly number[]): Promise<void> {
		const people = new Set(profileIds);
		for (const { albumId } of this.albums) {
			const theirs = albumShares
				.profilesOf(albumId)
				.filter((id) => people.has(id));
			for (let at = 0; at < theirs.length; at += PEOPLE_PER_REQUEST) {
				const some = theirs.slice(at, at + PEOPLE_PER_REQUEST);
				await unshareAlbum({ albumId, profileIds: some });
				for (const profileId of some)
					albumShares.set({ albumId, profileId, shared: false });
			}
		}
	}
}

export const albumAccess = new AlbumAccess();

registerAccountCache({ reset: () => albumAccess.reset() });
