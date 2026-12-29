import {
	type NoSayer,
	type Relation,
	relations,
	type Step,
	type Tastes,
	type Verdict,
} from "./model";

export const journalMarks = [
	"planned",
	"prospects",
	"met",
	"again",
	"never",
	"favorite",
	"inJournal",
	"noMe",
	"noHim",
	...relations,
] as const;
export type JournalMark = (typeof journalMarks)[number];

/** Whom he may want to leave out. */
export const hidable = ["noMe", "noHim"] as const;
export type Hidable = (typeof hidable)[number];

export type HistoryFilter = {
	marks: readonly JournalMark[];
	hide: readonly Hidable[];
};

export const NO_HISTORY_FILTER: HistoryFilter = {
	marks: [],
	hide: [],
};

export const filtersHistory = (filter: HistoryFilter): boolean =>
	filter.marks.length > 0 || filter.hide.length > 0;

/** Which of these kinks he is known to like. */
export const likedOf = ({
	kinks,
	tastes,
}: {
	kinks: readonly string[];
	tastes: Tastes;
}): string[] => kinks.filter((kink) => tastes[kink] === "likes");

export type HistoryFacts = {
	met: boolean;
	planned: boolean;
	step: Step | null;
	verdict: Verdict | null;
	no: NoSayer | null;
	relation: Relation | null;
	inJournal: boolean;
};

/** Only them, or everyone but them. */
export const hiding = (
	{ marks, hide }: HistoryFilter,
	{ status, on }: { status: Hidable; on: boolean },
): HistoryFilter => {
	const others = hide.filter((one) => one !== status);
	return on
		? {
				marks: marks.filter((mark) => mark !== status),
				hide: [...others, status],
			}
		: { marks, hide: others };
};

export const togglingMark = (
	{ marks, hide }: HistoryFilter,
	mark: JournalMark,
): HistoryFilter => {
	const chosen = marks.includes(mark);
	return {
		marks: chosen ? marks.filter((one) => one !== mark) : [...marks, mark],
		hide: chosen ? hide : hide.filter((one) => one !== mark),
	};
};

const NO = { noMe: "me", noHim: "him" } as const;

/** Any of the chosen marks. */
export function passesHistoryFilter({
	filter,
	facts: { met, planned, step, verdict, no, relation, inJournal },
	favorite,
}: {
	filter: HistoryFilter;
	facts: HistoryFacts;
	/** The favorite of Grindr. */
	favorite: boolean;
}): boolean {
	if (filter.hide.some((one) => NO[one] === no)) return false;
	return (
		filter.marks.length === 0 ||
		filter.marks.some((mark) => {
			switch (mark) {
				case "planned":
					return planned;
				case "prospects":
					return step !== null && no === null;
				case "met":
					return met;
				case "again":
					return verdict === "again" || verdict === "regular";
				case "never":
					return verdict === "never";
				case "favorite":
					return favorite;
				case "inJournal":
					return inJournal;
				case "noMe":
				case "noHim":
					return no === NO[mark];
				case "partner":
				case "dating":
				case "ex":
				case "friend":
				case "acquaintance":
					return relation === mark;
			}
		})
	);
}

/** In Browse nobody shows who is a no, unless he looks for them. */
export const passesInBrowse = (
	options: Parameters<typeof passesHistoryFilter>[0],
): boolean =>
	(options.facts.no === null ||
		options.filter.marks.some(
			(mark) => mark === "noMe" || mark === "noHim",
		)) &&
	passesHistoryFilter(options);
