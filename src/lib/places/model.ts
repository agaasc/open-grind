import z from "zod";

import { placeToCity } from "#lib/cities/model.ts";
import { distanceMeters } from "#lib/location/distance.ts";
import { encodeGeohash } from "#lib/model/geohash.ts";
import { moveItem } from "#lib/util/reorder.ts";

const placeSchema = z.object({
	name: z.string(),
	/** Such as "Malmö, Sweden", empty when the pin was only put somewhere. */
	area: z.string(),
	lat: z.number(),
	lon: z.number(),
	/** Where it stands in the list. */
	rank: z.number(),
});
export type Place = z.infer<typeof placeSchema>;

/** Null once it was deleted, so that other devices hear of it. */
const keptSchema = z.object({ place: placeSchema.nullable(), at: z.number() });

export const placesSchema = z.record(z.string(), keptSchema);
export type Places = z.infer<typeof placesSchema>;

export type SavedPlace = Place & { id: string };
export type Spot = Pick<Place, "area" | "lat" | "lon">;

export const PLACE_NAME_LENGTH = 40;

export const listPlaces = (places: Places): SavedPlace[] =>
	Object.entries(places)
		.flatMap(([id, { place }]) =>
			place === null ? [] : [{ ...place, id }],
		)
		.sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name));

/** The place that the app is set to, unless it follows the phone. */
export function placeAt({
	places,
	geohash,
	autoUpdateLocation,
}: {
	places: Places;
	geohash: string | null;
	autoUpdateLocation: boolean;
}): SavedPlace | null {
	if (autoUpdateLocation || geohash === null) return null;
	return (
		listPlaces(places).find((place) => encodeGeohash(place) === geohash) ??
		null
	);
}

export const nextRank = (places: Places): number =>
	Math.max(-1, ...listPlaces(places).map(({ rank }) => rank)) + 1;

/** Only those that stand elsewhere now are written anew. */
export function movePlace({
	places,
	from,
	to,
	now,
}: {
	places: Places;
	from: number;
	to: number;
	now: number;
}): Places {
	const moved = { ...places };
	const list = moveItem({ items: listPlaces(places), from, to });
	for (const [rank, { id, ...place }] of list.entries()) {
		if (place.rank !== rank)
			moved[id] = { place: { ...place, rank }, at: now };
	}
	return moved;
}

/** For each place the later word counts. */
export function mergePlaces(ours: Places, theirs: Places): Places {
	const merged = { ...ours };
	for (const [id, kept] of Object.entries(theirs)) {
		const known = merged[id];
		if (known === undefined || kept.at > known.at) merged[id] = kept;
	}
	return merged;
}

export type FoundPlace = {
	name: string;
	address: string | null;
	lat: number;
	lon: number;
};

const STILL_THERE_METERS = 3000;

/** The pin can be moved on after a search, then its name no longer fits. */
export function areaOf({
	found,
	pin,
}: {
	found: FoundPlace | null;
	pin: { lat: number; lon: number };
}): string {
	if (found === null) return "";
	if (distanceMeters({ from: found, to: pin }) > STILL_THERE_METERS)
		return "";
	const { name, region } = placeToCity(found);
	return [name, region].filter(Boolean).join(", ");
}
