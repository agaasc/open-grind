import z from "zod";

/** A place as Grindr's own search names it, never typed by hand. */
const citySchema = z.object({
	name: z.string(),
	/** Such as the country, empty when the search did not say. */
	region: z.string(),
	lat: z.number(),
	lon: z.number(),
});
export type City = z.infer<typeof citySchema>;

const givenSchema = z.object({
	/** Null once it was taken away, so that other devices hear of it. */
	city: citySchema.nullable(),
	at: z.number(),
	/** As the app last saw him, for when he is not nearby. */
	name: z.string().nullable(),
	photo: z.string().nullable(),
});

/** Who lives where, by profile. The same for all accounts. */
export const citiesSchema = z.record(z.string(), givenSchema);
export type Cities = z.infer<typeof citiesSchema>;

/** A city by its key, or those without one. Null for everyone. */
export type CityChoice = string | null;
export const NO_CITY = "none";

export const cityKey = ({ name, region }: City): string => `${name}|${region}`;

export function placeToCity({
	name,
	address,
	lat,
	lon,
}: {
	name: string;
	address: string | null;
	lat: number;
	lon: number;
}): City {
	const parts = (address ?? "").split(",").map((part) => part.trim());
	if (parts[0] === name) parts.shift();
	return { name, region: parts.filter(Boolean).join(", "), lat, lon };
}

export type UsedCity = { key: string; city: City; people: number[] };

/** Every city that somebody has, by name. */
export function usedCities(cities: Cities): UsedCity[] {
	const used = new Map<string, UsedCity>();
	for (const [profileId, { city }] of Object.entries(cities)) {
		if (city === null) continue;
		const key = cityKey(city);
		const known = used.get(key) ?? { key, city, people: [] };
		known.people.push(Number(profileId));
		used.set(key, known);
	}
	return [...used.values()].sort((a, b) =>
		a.key.localeCompare(b.key, undefined, { sensitivity: "base" }),
	);
}

export function passesCityFilter({
	choice,
	cities,
	profileId,
}: {
	choice: CityChoice;
	cities: Cities;
	profileId: number | undefined;
}): boolean {
	if (choice === null) return true;
	const city = cities[profileId ?? -1]?.city ?? null;
	return city === null ? choice === NO_CITY : cityKey(city) === choice;
}

/** For each person the later word counts. */
export function mergeCities(ours: Cities, theirs: Cities): Cities {
	const merged = { ...ours };
	for (const [profileId, given] of Object.entries(theirs)) {
		const known = merged[profileId];
		if (known === undefined || given.at > known.at)
			merged[profileId] = given;
	}
	return merged;
}
