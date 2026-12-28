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
	/** Leaves out those he is not interested in. */
	hideNotForMe: boolean;
};

export const NO_HISTORY_FILTER: HistoryFilter = {
	marks: [],
	hideNotForMe: false,
};

export const filtersHistory = (filter: HistoryFilter): boolean =>
	filter.marks.length > 0 || filter.hideNotForMe;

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
};

/** Only them, or everyone but them. */
export const hidingNotForMe = (
	filter: HistoryFilter,
	hideNotForMe: boolean,
): HistoryFilter => ({
	marks: hideNotForMe
		? filter.marks.filter((mark) => mark !== "notForMe")
		: filter.marks,
	hideNotForMe,
});

export const togglingMark = (
	{ marks, hideNotForMe }: HistoryFilter,
	mark: JournalMark,
): HistoryFilter => {
	const chosen = marks.includes(mark);
	return {
		marks: chosen ? marks.filter((one) => one !== mark) : [...marks, mark],
		hideNotForMe: hideNotForMe && (chosen || mark !== "notForMe"),
	};
};

/** Any of the chosen marks. */
export function passesHistoryFilter({
	filter,
	facts: { hookedUp, status, relation, inJournal },
	favorite,
}: {
	filter: HistoryFilter;
	facts: HistoryFacts;
	/** The favorite of Grindr. */
	favorite: boolean;
}): boolean {
	if (filter.hideNotForMe && status === "notForMe") return false;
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
