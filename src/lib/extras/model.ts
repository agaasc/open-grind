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
		extras: ["savedProfiles", "details", "city", "phones", "socials"],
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
	{ id: "browse", extras: ["distance", "places"] },
	{ id: "accounts", extras: ["moods", "accounts", "favorites"] },
	{
		id: "app",
		extras: ["backup", "sync", "color", "background", "fastMode"],
	},
	{ id: "corrections", extras: ["autoLocation", "typing"] },
] as const;

export type ExtraId = (typeof extraGroups)[number]["extras"][number];

export const allExtras: readonly ExtraId[] = extraGroups.flatMap(
	({ extras }) => [...extras],
);

const NEEDS: Partial<Record<ExtraId, ExtraId>> = {
	saveFromChats: "vault",
	sync: "backup",
};

export const needsOf = (id: ExtraId): ExtraId | undefined => NEEDS[id];

export type ExtrasChoice = {
	/** The original app, whatever else is chosen. */
	original: boolean;
	off: readonly ExtraId[];
};

export const isOn = (id: ExtraId, { original, off }: ExtrasChoice): boolean =>
	!original && !off.includes(id);

/** Those that are on and can not be without this one. */
export const neededBy = (id: ExtraId, choice: ExtrasChoice): ExtraId[] =>
	allExtras.filter((one) => NEEDS[one] === id && isOn(one, choice));

/** One that is turned on brings what it needs, turned off it takes the others. */
export function withExtra(
	{ original, off }: ExtrasChoice,
	{ id, on }: { id: ExtraId; on: boolean },
): ExtrasChoice {
	const now = new Set(off);
	const needed = NEEDS[id];
	if (on) {
		now.delete(id);
		if (needed !== undefined) now.delete(needed);
	} else
		for (const one of [id, ...neededBy(id, { original, off })])
			now.add(one);
	return { original, off: allExtras.filter((one) => now.has(one)) };
}

/** One that this version does not know is left out. */
export function readChoice(stored: string | null): ExtrasChoice {
	try {
		const { original, off } = JSON.parse(stored ?? "{}") as {
			original?: unknown;
			off?: unknown;
		};
		const names: unknown[] = Array.isArray(off) ? off : [];
		return {
			original: original === true,
			off: allExtras.filter((id) => names.includes(id)),
		};
	} catch {
		return { original: false, off: [] };
	}
}
