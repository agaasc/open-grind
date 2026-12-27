import {
	addFavoriteUser,
	getFavoriteNote,
	getFavoriteNotes,
	putFavoriteNote,
} from "#lib/api/users/favorites.ts";
import { preferencesSnapshot } from "#lib/app-data/preferences.svelte.ts";
import { nativeArchive } from "#lib/archive/native.ts";
import { getGrid } from "#lib/grid/grid.ts";
import { gridState } from "#lib/grid/grid-state.svelte.ts";
import { mayWork } from "#lib/keep-alive/allowed.ts";
import { transferSchema } from "./model";
import { FavoritesTransfer } from "./transfer-state.svelte";

const START_DELAY_MS = 20_000;
const BETWEEN_MS = { min: 60_000, more: 30_000 };

class NoLocationError extends Error {}

export const favoritesTransfer = new FavoritesTransfer({
	api: {
		list: async (page) => {
			const { geohash } = preferencesSnapshot();
			if (!geohash) throw new NoLocationError("No location chosen yet");
			const { items, nextPage } = await getGrid({
				nearbyGeoHash: geohash,
				favorites: true,
				pageNumber: page,
			});
			return {
				// Should Grindr ever ignore the filter, nobody else gets in.
				people: items
					.filter((item) => item.type === "lazy" || item.isFavorite)
					.map((item) => ({
						id: item.id,
						...(item.type === "lazy"
							? { name: "", photo: null }
							: {
									name: item.displayName ?? "",
									photo:
										item.profilePhotosHashes?.[0] ?? null,
								}),
					})),
				next: nextPage,
			};
		},
		notes: async () =>
			(await getFavoriteNotes()).map((note) => ({
				id: note.counterpartyId,
				note: note.notes,
				phone: note.phoneNumber,
			})),
		add: async (profileId) => {
			await addFavoriteUser({ profileId });
			gridState.setFavorite({ profileId, isFavorite: true });
		},
		addNote: async ({ id: profileId, note, phone }) => {
			const known = await getFavoriteNote({ profileId });
			if (known.notes !== "" || known.phoneNumber !== "") return;
			await putFavoriteNote({
				profileId,
				note: { notes: note, phoneNumber: phone },
			});
		},
	},
	store: {
		load: async () => {
			const text = await nativeArchive.loadFavorites();
			return transferSchema.parse(text === null ? {} : JSON.parse(text));
		},
		save: async (transfer) => {
			await nativeArchive.saveFavorites(JSON.stringify(transfer));
		},
	},
});

/** Goes on with a transfer while the app is open, about one a minute. */
export function continueFavoritesTransfer(ourProfileId: number): () => void {
	let timer: ReturnType<typeof setTimeout>;
	let stopped = false;
	const step = async () => {
		try {
			await favoritesTransfer.load();
			if (mayWork()) {
				await favoritesTransfer.step({
					ourProfileId,
					nearby: new Set(gridState.profiles.map(({ id }) => id)),
				});
			}
		} catch (error) {
			console.error(error);
		}
		if (stopped) return;
		timer = setTimeout(
			() => void step(),
			BETWEEN_MS.min + Math.random() * BETWEEN_MS.more,
		);
	};
	timer = setTimeout(() => void step(), START_DELAY_MS);
	return () => {
		stopped = true;
		clearTimeout(timer);
	};
}
