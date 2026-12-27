import { extra } from "#lib/extras/extras.svelte.ts";
import {
	preferencesSnapshot,
	setPreferences,
} from "#lib/app-data/preferences.svelte.ts";
import type { NamedProfile } from "./everyone";
import type { Cities, City, CityChoice } from "./model";

/** Until the app is opened again, like the other filters. */
const chosen = $state<{ grid: CityChoice; inbox: CityChoice }>({
	grid: null,
	inbox: null,
});
export const cityFilter = {
	get grid(): CityChoice {
		return extra("city") ? chosen.grid : null;
	},
	set grid(choice) {
		chosen.grid = choice;
	},
	get inbox(): CityChoice {
		return extra("city") ? chosen.inbox : null;
	},
	set inbox(choice) {
		chosen.inbox = choice;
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
