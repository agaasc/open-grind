import {
	type PersonStatus,
	type Relation,
	relations,
	type Tastes,
} from "./model";

/** The same choices as when holding the star on a profile. */
export const journalMarks = [
	"met",
	"favorite",
	"inJournal",
	"prospective",
	"dating",
	"notForMe",
	"notIntoMe",
	...relations,
] as const satisfies (PersonStatus | Relation | "favorite" | "inJournal")[];
export type JournalMark = (typeof journalMarks)[number];

export type HistoryFilter = {
	marks: readonly JournalMark[];
	/** All of them have to fit. */
	tastes: Tastes;
	/** Whoever likes at least one of his own kinks. */
	myKinks: boolean;
};

export const NO_HISTORY_FILTER: HistoryFilter = {
	marks: [],
	tastes: {},
	myKinks: false,
};

export const filtersHistory = (filter: HistoryFilter): boolean =>
	filter.marks.length > 0 || filtersTastes(filter);

export const filtersTastes = ({ tastes, myKinks }: HistoryFilter): boolean =>
	myKinks || Object.keys(tastes).length > 0;

/** Which of these kinks he is known to like. */
export const likedOf = ({
	kinks,
	tastes,
}: {
	kinks: readonly string[];
	tastes: Tastes;
}): string[] => kinks.filter((kink) => tastes[kink] === "likes");

export type HistoryFacts = {
	hookedUp: boolean;
	status: PersonStatus | null;
	relation: Relation | null;
	inJournal: boolean;
	tastes: Tastes;
	likesMyKinks: boolean;
};

/** Any of the chosen marks, and all that was chosen of his tastes. */
export function passesHistoryFilter({
	filter,
	facts: { hookedUp, status, relation, inJournal, tastes, likesMyKinks },
	favorite,
}: {
	filter: HistoryFilter;
	facts: HistoryFacts;
	/** The favorite of Grindr. */
	favorite: boolean;
}): boolean {
	if (filter.myKinks && !likesMyKinks) return false;
	const fits = Object.entries(filter.tastes).every(
		([tag, taste]) => tastes[tag] === taste,
	);
	if (!fits) return false;
	return (
		filter.marks.length === 0 ||
		filter.marks.some((mark) => {
			switch (mark) {
				case "favorite":
					// Everyone with a status is one too, so those are left out.
					return favorite && status === null && relation === null;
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
				case "partner":
				case "ex":
				case "friend":
				case "acquaintance":
					return relation === mark;
			}
		})
	);
}
