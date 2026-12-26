import {
	preferencesSnapshot,
	setPreferences,
} from "#lib/app-data/preferences.svelte.ts";
import type { NamedProfile } from "./everyone";
import type { Cities, City, CityChoice } from "./model";

/** Until the app is opened again, like the other filters. */
export const cityFilter = $state<{ grid: CityChoice; inbox: CityChoice }>({
	grid: null,
	inbox: null,
});

export const cities = (): Cities => preferencesSnapshot().cities;

export const cityOf = (profileId: number | undefined): City | null =>
	cities()[profileId ?? -1]?.city ?? null;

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
