import type { PersonStatus } from "./model";

/** The same choices as when holding the star on a profile. */
export const journalMarks = [
	"met",
	"favorite",
	"inJournal",
	"dating",
	"notForMe",
	"notIntoMe",
] as const satisfies (PersonStatus | "favorite" | "inJournal")[];
export type JournalMark = (typeof journalMarks)[number];

export type HistoryFilter = {
	hookedUp: boolean;
	marks: readonly JournalMark[];
};

export const NO_HISTORY_FILTER: HistoryFilter = {
	hookedUp: false,
	marks: [],
};

export const filtersHistory = (filter: HistoryFilter): boolean =>
	filter.hookedUp || filter.marks.length > 0;

export type HistoryFacts = {
	hookedUp: boolean;
	status: PersonStatus | null;
	inJournal: boolean;
};

/** One of the chosen marks, and everything else that is chosen. */
export function passesHistoryFilter({
	filter,
	facts: { hookedUp, status, inJournal },
	favorite,
}: {
	filter: HistoryFilter;
	facts: HistoryFacts;
	/** The favorite of Grindr. */
	favorite: boolean;
}): boolean {
	if (filter.hookedUp && !hookedUp) return false;
	return (
		filter.marks.length === 0 ||
		filter.marks.some((mark) => {
			switch (mark) {
				case "favorite":
					// Everyone with a status is one too, so those are left out.
					return favorite && status === null;
				case "inJournal":
					return inJournal;
				case "met":
				case "dating":
				case "notForMe":
				case "notIntoMe":
					return status === mark;
			}
		})
	);
}
