import type { PersonStatus } from "./model";

export type HistoryFilter = {
	hookedUp: boolean;
	statuses: readonly PersonStatus[];
};

export const NO_HISTORY_FILTER: HistoryFilter = {
	hookedUp: false,
	statuses: [],
};

export const filtersHistory = (filter: HistoryFilter): boolean =>
	filter.hookedUp || filter.statuses.length > 0;

export type HistoryFacts = {
	hookedUp: boolean;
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
	return (
		filter.statuses.length === 0 ||
		(facts.status !== null && filter.statuses.includes(facts.status))
	);
}
