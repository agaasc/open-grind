import { extra } from "#lib/extras/extras.svelte.ts";
import {
	preferencesSnapshot,
	setPreferences,
} from "#lib/app-data/preferences.svelte.ts";
import { locationRequest } from "#lib/location/location-request.svelte.ts";
import { encodeGeohash } from "#lib/model/geohash.ts";
import {
	listPlaces,
	movePlace,
	nextRank,
	type Place,
	placeAt,
	type Places,
	type SavedPlace,
} from "./model";

/** What the location was, to go back to it. */
export type Whereabouts = {
	geohash: string | null;
	autoUpdateLocation: boolean;
};

const places = (): Places => preferencesSnapshot().places ?? {};

export const savedPlaces = (): SavedPlace[] =>
	extra("places") ? listPlaces(places()) : [];

export function whereabouts(): Whereabouts {
	const { geohash, autoUpdateLocation } = preferencesSnapshot();
	return { geohash, autoUpdateLocation };
}

export const currentPlace = (): SavedPlace | null =>
	extra("places") ? placeAt({ places: places(), ...whereabouts() }) : null;

export async function goTo(there: Whereabouts): Promise<void> {
	// A fix that is still on its way must not move it again.
	if (!there.autoUpdateLocation) locationRequest.abort();
	await setPreferences(there);
}

export const goToSpot = (spot: { lat: number; lon: number }): Promise<void> =>
	goTo({ geohash: encodeGeohash(spot), autoUpdateLocation: false });

export async function savePlace({
	id,
	place,
}: {
	/** Null for a new one. */
	id: string | null;
	place: Omit<Place, "rank">;
}): Promise<void> {
	const all = places();
	const known = id === null ? null : (all[id]?.place ?? null);
	const wasHere = id !== null && currentPlace()?.id === id;
	const rank = known?.rank ?? nextRank(all);
	await setPreferences({
		places: {
			...all,
			[id ?? crypto.randomUUID()]: {
				place: { ...place, rank },
				at: Date.now(),
			},
		},
	});
	if (wasHere) await goToSpot(place);
}

export async function removePlace(id: string): Promise<void> {
	await setPreferences({
		places: { ...places(), [id]: { place: null, at: Date.now() } },
	});
}

export async function reorderPlaces(move: {
	from: number;
	to: number;
}): Promise<void> {
	await setPreferences({
		places: movePlace({ places: places(), ...move, now: Date.now() }),
	});
}
