import {
	keepListFilters,
	listFilters,
} from "#lib/app-data/list-filters.svelte.ts";
import { extra } from "#lib/extras/extras.svelte.ts";
import {
	preferencesSnapshot,
	setPreferences,
} from "#lib/app-data/preferences.svelte.ts";
import type { NamedProfile } from "./everyone";
import type { Cities, City, CityChoice } from "./model";

/** Stays set until it is taken away, like the other filters. */
export const cityFilter = {
	get grid(): CityChoice {
		return extra("city") ? listFilters().gridCity : null;
	},
	set grid(choice) {
		keepListFilters({ gridCity: choice });
	},
	get inbox(): CityChoice {
		return extra("city") ? listFilters().inboxCity : null;
	},
	set inbox(choice) {
		keepListFilters({ inboxCity: choice });
	},
};

export const cities = (): Cities => preferencesSnapshot().cities;

export const cityOf = (profileId: number | undefined): City | null =>
	extra("city") ? (cities()[profileId ?? -1]?.city ?? null) : null;

export async function setCity({
	profile,
	city,
}: {
	profile: NamedProfile;
	city: City | null;
}): Promise<void> {
	await setCityForAll({ people: [profile], city });
}

export async function setCityForAll({
	people,
	city,
}: {
	people: readonly NamedProfile[];
	city: City | null;
}): Promise<void> {
	const at = Date.now();
	await setPreferences({
		cities: {
			...cities(),
			...Object.fromEntries(
				people.map(({ profileId, name, photo }) => [
					profileId,
					{ city, name, photo, at },
				]),
			),
		},
	});
}
