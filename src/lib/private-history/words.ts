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
