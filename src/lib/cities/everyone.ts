import type { GridProfile } from "#lib/grid/grid.ts";
import { distanceMeters } from "#lib/location/distance.ts";
import { type Cities, type City, usedCities } from "./model";

/** Further away it is too likely that he lives elsewhere. */
export const EVERYONE_WITHIN_METRES = 10_000;

export type NamedProfile = {
	profileId: number;
	name: string | null;
	photo: string | null;
};

/** Who in Browse gets a city that is set for everyone, and who does not. */
export function peopleForCity({
	profiles,
	cities,
}: {
	profiles: readonly GridProfile[];
	cities: Cities;
}): {
	people: NamedProfile[];
	having: number;
	further: number;
	/** They hide their distance, or it is not loaded yet. */
	unknown: number;
} {
	const people: NamedProfile[] = [];
	let [having, further, unknown] = [0, 0, 0];
	for (const profile of profiles) {
		if ((cities[profile.id]?.city ?? null) !== null) having += 1;
		else if (profile.type === "lazy" || profile.distance === null)
			unknown += 1;
		else if (profile.distance > EVERYONE_WITHIN_METRES) further += 1;
		else
			people.push({
				profileId: profile.id,
				name: profile.displayName,
				photo: profile.profilePhotosHashes?.[0] ?? null,
			});
	}
	return { people, having, further, unknown };
}

/** Cities given before, the nearest first. */
export const nearestCities = ({
	cities,
	from,
}: {
	cities: Cities;
	from: { lat: number; lon: number };
}): { city: City; metres: number }[] =>
	usedCities(cities)
		.map(({ city }) => ({
			city,
			metres: distanceMeters({ from, to: city }),
		}))
		.sort((a, b) => a.metres - b.metres);
