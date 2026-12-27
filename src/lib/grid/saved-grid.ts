import { accountOf } from "#lib/saved-profiles/account.ts";
import type { SavedProfile } from "#lib/saved-profiles/model.ts";
import type { GridProfile, RenderedGridProfile } from "./grid";

/** About 5 km, so that a walk does not make it another place. */
const COARSE = 5;

type Source = {
	ready: () => Promise<unknown>;
	grid: (options: { account: number; query: string }) => SavedProfile[];
	note: (grid: { account: number; query: string; ids: number[] }) => void;
	face: (profile: SavedProfile) => string | null;
};

let source: Source | null = null;

/** Set once the app keeps profiles, so the grid works the same without. */
export function saveGridIn(next: Source | null): void {
	source = next;
}

const asTile = (
	profile: SavedProfile,
	photo: string | null,
): RenderedGridProfile => ({
	...{ type: "rendered", id: profile.id, displayName: profile.name },
	...{ age: profile.age, distance: null, unread: null },
	profilePhotosHashes: profile.photos,
	...{ onlineUntil: null, seen: null, isFavorite: profile.favorite },
	...{ isVisiting: false, hasChattedInLast24Hrs: false },
	...{ rightNow: "NOT_ACTIVE", saved: { photo } },
});

export const savedGrid = {
	queryOf: ({ geohash, filters }: { geohash: string; filters: unknown }) =>
		JSON.stringify([geohash.slice(0, COARSE), filters]),

	async items(query: string): Promise<GridProfile[]> {
		const account = accountOf();
		if (source === null || account === null) return [];
		try {
			await source.ready();
		} catch {
			return [];
		}
		const { grid, face } = source;
		return grid({ account, query }).map((profile) =>
			asTile(profile, face(profile)),
		);
	},

	note({ query, items }: { query: string; items: readonly GridProfile[] }) {
		const account = accountOf();
		if (source === null || account === null) return;
		source.note({ account, query, ids: items.map(({ id }) => id) });
	},
};
