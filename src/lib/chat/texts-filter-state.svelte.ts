import {
	keepListFilters,
	listFilters,
} from "#lib/app-data/list-filters.svelte.ts";
import { extra } from "#lib/extras/extras.svelte.ts";
import type { TextsChoice } from "./texts-filter";

/** Stays set until it is taken away, like the other filters of the grid. */
export const textsFilter = {
	get grid(): TextsChoice | null {
		return extra("replies") ? listFilters().gridTexts : null;
	},
	set grid(choice) {
		keepListFilters({ gridTexts: choice });
	},
	get inbox(): TextsChoice | null {
		return extra("replies") ? listFilters().inboxTexts : null;
	},
	set inbox(choice) {
		keepListFilters({ inboxTexts: choice });
	},
};
