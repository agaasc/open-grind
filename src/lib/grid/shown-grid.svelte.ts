import { textsFilter } from "#lib/chat/texts-filter-state.svelte.ts";
import { passesTextsFilter } from "#lib/chat/texts-filter.ts";
import { cities, cityFilter } from "#lib/cities/cities.svelte.ts";
import { passesCityFilter } from "#lib/cities/model.ts";
import {
	filtersHistory,
	passesInBrowse,
} from "#lib/private-history/history-filter.ts";
import { historyFilters } from "#lib/private-history/history-filter-state.svelte.ts";
import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
import {
	repliesByProfile,
	textedProfiles,
} from "#lib/private-history/texted.svelte.ts";
import { isPastDistance, withinDistance } from "./distance-filter";
import type { GridProfile } from "./grid";
import { gridLimit } from "./grid-distance";
import { gridState } from "./grid-state.svelte";

/** Without a stop, a filter that fits nobody would load the whole grid. */
export const CHECK_AT_ONCE = 300;

/**
 * The grid as it is shown. Grindr knows nothing of these filters, so they apply
 * to what it sent, and to whoever swipes from one profile to the next as well.
 */
class ShownGrid {
	readonly #historyFilter = $derived(historyFilters.grid);
	readonly #byHistory = $derived(
		privateHistory.open && filtersHistory(this.#historyFilter),
	);
	/** Whoever is a no does not show, which is no filter to tell about. */
	readonly #leavesOutNo = $derived(
		privateHistory.open &&
			privateHistory.settings.showInGrid &&
			privateHistory.people.some(({ no }) => no !== null),
	);
	readonly distance = $derived(gridLimit());
	readonly filteringByList = $derived(
		this.#byHistory ||
			textsFilter.grid !== null ||
			cityFilter.grid !== null,
	);
	readonly filtering = $derived(
		this.filteringByList || this.distance !== null,
	);
	/** Favorites do not come from near to far. */
	readonly pastDistance = $derived(
		this.distance !== null &&
			!gridState.filters.current.isFavorite &&
			isPastDistance({
				profiles: gridState.profiles,
				metres: this.distance.metres,
			}),
	);
	readonly #passing: GridProfile[] = $derived.by(() => {
		const textsChoice = textsFilter.grid;
		const texted = textsChoice === null ? null : textedProfiles();
		const replies = textsChoice === null ? null : repliesByProfile();
		const within =
			this.distance === null
				? null
				: withinDistance({
						profiles: gridState.profiles,
						limit: this.distance,
					});
		return gridState.profiles.filter(
			(profile) =>
				(within?.has(profile.id) ?? true) &&
				passesTextsFilter({
					choice: textsChoice,
					replied: replies?.get(profile.id) ?? null,
					texted:
						(texted?.has(profile.id) ?? false) ||
						(profile.type === "rendered" &&
							profile.hasChattedInLast24Hrs),
				}) &&
				passesCityFilter({
					choice: cityFilter.grid,
					cities: cities(),
					profileId: profile.id,
				}) &&
				(!(this.#byHistory || this.#leavesOutNo) ||
					passesInBrowse({
						filter: this.#historyFilter,
						facts: privateHistory.factsOf(profile.id),
						favorite:
							profile.type === "rendered" && profile.isFavorite,
					})),
		);
	});

	get #choosing(): boolean {
		return this.filtering || this.#leavesOutNo;
	}

	get profiles(): GridProfile[] {
		return this.#choosing ? this.#passing : gridState.profiles;
	}

	get paging(): typeof gridState.paging {
		return gridState.paging;
	}

	get revealProfileId(): number | null {
		return gridState.revealProfileId;
	}
	set revealProfileId(profileId: number | null) {
		gridState.revealProfileId = profileId;
	}

	indexInProfiles(profileId: number): number {
		return this.#choosing
			? this.profiles.findIndex(({ id }) => id === profileId)
			: gridState.indexInProfiles(profileId);
	}

	/** Also someone who no longer passes, his page may be open. */
	profileById(profileId: number): GridProfile | null {
		return gridState.profileById(profileId);
	}

	/** How many were looked at so far. */
	get checked(): number {
		return gridState.profiles.length;
	}

	/** Whether the next page may have someone, when this one had nobody. */
	get worthSearching(): boolean {
		if (!this.filtering || this.pastDistance) return false;
		const last = this.profiles.at(-1);
		const after =
			last === undefined ? 0 : gridState.indexInProfiles(last.id) + 1;
		return this.checked - after < CHECK_AT_ONCE;
	}
}

export const shownGrid = new ShownGrid();
