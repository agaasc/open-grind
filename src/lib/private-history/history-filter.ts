import type { PersonStatus } from "./model";

/** The same choices as when holding the star on a profile. */
export const journalMarks = [
	"met",
	"favorite",
	"inJournal",
	"prospective",
	"dating",
	"notForMe",
	"notIntoMe",
] as const satisfies (PersonStatus | "favorite" | "inJournal")[];
export type JournalMark = (typeof journalMarks)[number];

export type HistoryFilter = {
	marks: readonly JournalMark[];
};

export const NO_HISTORY_FILTER: HistoryFilter = {
	marks: [],
};

export const filtersHistory = (filter: HistoryFilter): boolean =>
	filter.marks.length > 0;

export type HistoryFacts = {
	hookedUp: boolean;
	status: PersonStatus | null;
	inJournal: boolean;
};

/** Any of the chosen marks. */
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
					// Also whoever has a meeting and another status.
					return hookedUp;
				case "prospective":
				case "dating":
				case "notForMe":
				case "notIntoMe":
					return status === mark;
			}
		})
	);
}
