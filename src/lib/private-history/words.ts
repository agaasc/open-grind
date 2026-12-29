/** Records of this version. Those without it are read by `upgrade.ts`. */
export const VERSION = 2;

/** Who was top and who was bottom, which one list would not tell. */
export const I_BOTTOMED = "I bottomed";
export const I_TOPPED = "I topped";

/** How much something matters, from "never" to "must have". */
export const wishLevels = [0, 1, 2, 3, 4] as const;
export type WishLevel = (typeof wishLevels)[number];
/** What is not listed does not matter to him. */
export const DONT_CARE = 2;
export const LIKE = 3;
export const wishOfTag = (tag: string): string => `tag:${tag}`;
