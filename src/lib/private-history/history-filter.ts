import type { PersonStatus } from "./model";

export type HistoryFilter = {
	hookedUp: boolean;
	/** Null while it does not matter. */
	texted: boolean | null;
	/** Texted by us, and answered or not. Null while it does not matter. */
	replied: boolean | null;
	statuses: readonly PersonStatus[];
};

export const NO_HISTORY_FILTER: HistoryFilter = {
	hookedUp: false,
	texted: null,
	replied: null,
	statuses: [],
};

export const filtersHistory = (filter: HistoryFilter): boolean =>
	filter.hookedUp ||
	filter.texted !== null ||
	filter.replied !== null ||
	filter.statuses.length > 0;

export type HistoryFacts = {
	hookedUp: boolean;
	/** Any message, from either of the two. */
	texted: boolean;
	/** Null when we never wrote to him, or it is not known. */
	replied: boolean | null;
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
	if (filter.replied !== null && filter.replied !== facts.replied)
		return false;
	return (
		filter.statuses.length === 0 ||
		(facts.status !== null && filter.statuses.includes(facts.status))
	);
}
