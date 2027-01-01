/** Records of this version. Those without it are read by `upgrade.ts`. */
export const VERSION = 2;

/** Who was top and who was bottom, which one list would not tell. */
export const I_BOTTOMED = "I bottomed";
export const I_TOPPED = "I topped";

/** Where he lives. */
export const HIS_PLACE = "His place";
export const THEIR_PLACE_BEFORE = "Their place";

/** How much something matters, from "never" to "must have". */
export const wishLevels = [0, 1, 2, 3, 4] as const;
export type WishLevel = (typeof wishLevels)[number];
/** What is not listed does not matter to him. */
export const DONT_CARE = 2;
export const LIKE = 3;

export const BAREBACK = "bareback";
export const CONDOMS = "condoms";
/** The same thing by another name, here the keys of Grindr and his own words. */
const SAME: Record<string, string> = {
	bb: BAREBACK,
	bareback: BAREBACK,
	condoms: CONDOMS,
	condom: CONDOMS,
	condomsonly: CONDOMS,
	safersex: CONDOMS,
	"safer sex": CONDOMS,
	armpits: "pits",
	fisting: "ff",
	kiss: "kissing",
	"making out": "kissing",
	cuddle: "cuddling",
	rim: "rimming",
	watersports: "ws",
	outdoors: "public",
};

/** The same for a tag of Grindr, by its key, and one of his own. */
export function wishOfTag(tag: string): string {
	const name = tag.trim().toLowerCase();
	const same = SAME[name] ?? name;
	return same === BAREBACK || same === CONDOMS ? same : `tag:${same}`;
}

/** More words for the same, only to offer and to show it once. */
const ALIKE: Record<string, string> = {
	bottoming: `tag:${I_BOTTOMED.toLowerCase()}`,
	topping: `tag:${I_TOPPED.toLowerCase()}`,
	handjob: "tag:hand job",
	blowjob: "tag:oral",
	"blow job": "tag:oral",
	rimjob: "tag:rimming",
	"rim job": "tag:rimming",
	dominant: "tag:dom",
	submissive: "tag:sub",
	foot: "tag:feet",
	cuddles: "tag:cuddling",
	// Other than for a wish, this is more than a kiss.
	"making out": "tag:making out",
	"make out": "tag:making out",
};

/** Hookbook and some others put an emoji before it. */
const plain = (tag: string) =>
	tag
		.replace(/^[^\p{L}\p{N}]+/u, "")
		.replaceAll(/[\s_-]+/gu, " ")
		.trim()
		.toLowerCase() || tag.trim();

/**
 * Two tags that mean the same give the same, whether one is of Grindr and the
 * other his own. Grindr's may be written in any language, by their key.
 */
export function meaningOf(
	tag: string,
	texts: ReadonlyMap<string, string> = new Map(),
): string {
	const name = plain(tag);
	const alike = ALIKE[name];
	if (alike !== undefined) return alike;
	if (texts.has(tag)) return wishOfTag(tag);
	for (const [key, text] of texts)
		if (plain(text) === name) return wishOfTag(key);
	return wishOfTag(name);
}

/** The first of those that mean the same. */
export function onceEach(
	tags: readonly string[],
	texts?: ReadonlyMap<string, string>,
): string[] {
	const seen = new Set<string>();
	return tags.filter((tag) => {
		const meaning = meaningOf(tag, texts);
		if (seen.has(meaning)) return false;
		seen.add(meaning);
		return true;
	});
}
