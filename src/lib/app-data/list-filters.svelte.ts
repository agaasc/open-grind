import type { ListFilters } from "./list-filters";
import { preferencesSnapshot, setPreferences } from "./preferences.svelte";

/** Chosen just now, and still on its way to the settings. */
const fresh = $state<{ filters: ListFilters | null }>({ filters: null });

export const listFilters = (): ListFilters =>
	fresh.filters ?? preferencesSnapshot().listFilters;

/** Shows at once, and is still there when the app is opened again. */
export function keepListFilters(change: Partial<ListFilters>): void {
	const filters = $state.snapshot({
		...listFilters(),
		...change,
	}) as ListFilters;
	fresh.filters = filters;
	const mine = fresh.filters;
	setPreferences({ listFilters: filters })
		.then(() => {
			if (fresh.filters === mine) fresh.filters = null;
		})
		.catch((error: unknown) => console.error(error));
}
