import {
	keepListFilters,
	listFilters,
} from "#lib/app-data/list-filters.svelte.ts";
import type { HistoryFilter } from "./history-filter";

const copyOf = (filter: HistoryFilter) => ({
	marks: [...filter.marks],
	hide: [...filter.hide],
});

/** Kept with the other filters, and only looked at while the journal is open. */
export const historyFilters = {
	get grid(): HistoryFilter {
		return listFilters().gridMarks;
	},
	set grid(filter) {
		keepListFilters({ gridMarks: copyOf(filter) });
	},
	get inbox(): HistoryFilter {
		return listFilters().inboxMarks;
	},
	set inbox(filter) {
		keepListFilters({ inboxMarks: copyOf(filter) });
	},
};
