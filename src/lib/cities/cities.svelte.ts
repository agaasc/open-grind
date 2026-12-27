import {
	preferencesSnapshot,
	setPreferences,
} from "#lib/app-data/preferences.svelte.ts";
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
	profile: { profileId: number; name: string | null; photo: string | null };
	city: City | null;
}): Promise<void> {
	const { profileId, name, photo } = profile;
	await setPreferences({
		cities: {
			...cities(),
			[profileId]: { city, name, photo, at: Date.now() },
		},
	});
}
