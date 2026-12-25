import type { PersonStatus } from "./model";

export type HistoryFilter = {
	hookedUp: boolean;
	/** Null while it does not matter. */
	texted: boolean | null;
	statuses: readonly PersonStatus[];
};

export const NO_HISTORY_FILTER: HistoryFilter = {
	hookedUp: false,
	texted: null,
	statuses: [],
};

export const filtersHistory = (filter: HistoryFilter): boolean =>
	filter.hookedUp || filter.texted !== null || filter.statuses.length > 0;

export type HistoryFacts = {
	hookedUp: boolean;
	/** Any message, from either of the two. */
	texted: boolean;
	status: PersonStatus | null;
};

/** One of the chosen statuses, and everything else that is chosen. */
export function passesHistoryFilter({
	filter,
	facts,
}: {
	filter: HistoryFilter;
	facts: HistoryFacts;
}): boolean {
	if (filter.hookedUp && !facts.hookedUp) return false;
	if (filter.texted !== null && filter.texted !== facts.texted) return false;
	return (
		filter.statuses.length === 0 ||
		(facts.status !== null && filter.statuses.includes(facts.status))
	);
}
