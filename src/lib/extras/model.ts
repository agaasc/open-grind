/** What was added to the original app, in the order of the settings. */
export const extraGroups = [
	{
		id: "chats",
		extras: [
			"chatCache",
			"search",
			"phrases",
			"replies",
			"oldChats",
			"gone",
			"enter",
		],
	},
	{
		id: "people",
		extras: [
			"savedProfiles",
			"details",
			"chatDetails",
			"city",
			"phones",
			"socials",
			"meets",
			"health",
			"bottoming",
			"myMeets",
		],
	},
	{
		id: "albums",
		extras: [
			"vault",
			"saveFromChats",
			"albumsTab",
			"albumLimit",
			"stopSharing",
			"albumAccess",
		],
	},
	{ id: "browse", extras: ["distance", "places", "tabToTop"] },
	{ id: "accounts", extras: ["moods", "accounts", "favorites"] },
	{
		id: "app",
		extras: [
			"backup",
			"sync",
			"color",
			"background",
			"localNotices",
			"fastMode",
		],
	},
	{ id: "corrections", extras: ["autoLocation", "typing"] },
] as const;

export type ExtraId = (typeof extraGroups)[number]["extras"][number];

export const allExtras: readonly ExtraId[] = extraGroups.flatMap(
	({ extras }) => [...extras],
);

const NEEDS: Partial<Record<ExtraId, ExtraId>> = {
	saveFromChats: "vault",
	chatDetails: "details",
	sync: "backup",
	myMeets: "sync",
	localNotices: "background",
};

/** Off until someone asks for it. */
const ASKED_FOR: readonly ExtraId[] = ["localNotices"];

export const needsOf = (id: ExtraId): ExtraId | undefined => NEEDS[id];

export type ExtrasChoice = {
	/** The original app, whatever else is chosen. */
	original: boolean;
	off: readonly ExtraId[];
	/** Those of the ones off at first that someone turned on. */
	on: readonly ExtraId[];
};

export const isOn = (
	id: ExtraId,
	{ original, off, on }: ExtrasChoice,
): boolean =>
	!original &&
	!off.includes(id) &&
	(!ASKED_FOR.includes(id) || on.includes(id));

/** Those that are on and can not be without this one. */
export const neededBy = (id: ExtraId, choice: ExtrasChoice): ExtraId[] =>
	allExtras.filter((one) => NEEDS[one] === id && isOn(one, choice));

/** One that is turned on brings what it needs, turned off it takes the others. */
export function withExtra(
	choice: ExtrasChoice,
	{ id, on }: { id: ExtraId; on: boolean },
): ExtrasChoice {
	const now = new Set(choice.off);
	const asked = new Set(choice.on);
	const needed = NEEDS[id];
	if (on) {
		now.delete(id);
		if (ASKED_FOR.includes(id)) asked.add(id);
		if (needed !== undefined) now.delete(needed);
	} else
		for (const one of [id, ...neededBy(id, choice)])
			if (ASKED_FOR.includes(one)) asked.delete(one);
			else now.add(one);
	return {
		original: choice.original,
		off: allExtras.filter((one) => now.has(one)),
		on: allExtras.filter((one) => asked.has(one)),
	};
}

/** One that this version does not know is left out. */
export function readChoice(stored: string | null): ExtrasChoice {
	try {
		const { original, off, on } = JSON.parse(stored ?? "{}") as {
			original?: unknown;
			off?: unknown;
			on?: unknown;
		};
		const known = (names: unknown) =>
			allExtras.filter(
				(id) => Array.isArray(names) && names.includes(id),
			);
		return {
			original: original === true,
			off: known(off),
			on: known(on),
		};
	} catch {
		return { original: false, off: [], on: [] };
	}
}
