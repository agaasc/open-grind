import z from "zod";

import { savedProfile as withoutTheMoment } from "#lib/chat-cache/model.ts";
import { type Profile, profileSchema } from "#lib/model/users/profiles.ts";
import { deepEqual } from "#lib/util/deep-equal.ts";

/** What Open Grind tells the other app of someone, see `#lib/people`. */
export const contactSchema = z.object({
	/** Which account of his they wrote with. */
	account: z.number().nullable(),
	wroteAt: z.number().nullable(),
	/** When both last wrote, and not only one of them. */
	talkedAt: z.number().nullable(),
	metres: z.number().nullable(),
	metresAt: z.number().nullable(),
});
export type Contact = z.infer<typeof contactSchema>;

export const savedProfileSchema = z.object({
	kind: z.literal("profile"),
	id: z.number(),
	name: z.string().nullable(),
	age: z.number().nullable(),
	/** His first photo, and with the whole profile the others too. */
	photos: z.array(z.string()),
	/** Which copies of them are here. */
	kept: z.array(z.string()).default([]),
	/** Of the whole profile, once it was opened. */
	info: z.unknown().nullable().default(null),
	favorite: z.boolean().default(false),
	seenAt: z.number(),
	gone: z
		.object({ at: z.number(), blocked: z.boolean() })
		.nullable()
		.default(null),
	blockedAt: z.number().nullable().default(null),
	/** Only in the copy for the other app. */
	contact: contactSchema.nullable().optional(),
});
export type SavedProfile = z.infer<typeof savedProfileSchema>;

/** Who was in Browse last, for each account with what was asked for. */
export const savedGridSchema = z.object({
	kind: z.literal("grid"),
	account: z.number(),
	query: z.string(),
	ids: z.array(z.number()),
});
export type SavedGrid = z.infer<typeof savedGridSchema>;

export const recordSchema = z.discriminatedUnion("kind", [
	savedProfileSchema,
	savedGridSchema,
]);

export { thumbId } from "./photo-id";

/** Neither where or when he was, nor anything about his health. */
export const forKeeping = (profile: Profile): Profile => ({
	...withoutTheMoment(profile),
	...{ hivStatus: null, lastTestedDate: null },
	...{ vaccines: [], sexualHealth: [] },
	...{ tapped: false, tapType: null, lastReceivedTapTimestamp: null },
	lastChatTimestamp: null,
});

/** The whole profile, null when only his tile was seen. */
export const infoOf = ({ info }: SavedProfile): Profile | null =>
	info === null ? null : (profileSchema.safeParse(info).data ?? null);

export type Seen = {
	id: number;
	name: string | null;
	age: number | null | undefined;
	photos: string[];
	favorite: boolean;
	profile?: Profile;
	/** Older than what may be known, so it only counts for a stranger. */
	unlessKnown?: boolean;
};

const DAY_MS = 24 * 60 * 60 * 1000;
/** So often the day he was last seen is written anew. */
const SEEN_EVERY_MS = DAY_MS / 2;

/** The record after he was seen once more, the same one when nothing is new. */
export function afterSeeing({
	known,
	seen: { id, name, age, photos, favorite, profile },
	now,
}: {
	known: SavedProfile | undefined;
	seen: Seen;
	now: number;
}): SavedProfile {
	const changedPhoto = photos[0] !== known?.photos[0];
	const next: SavedProfile = {
		...{ kind: "profile", id, name, favorite },
		age: age === undefined ? (known?.age ?? null) : age,
		// A tile tells only the first, which may have moved up. Without any
		// now, the latest he had stay.
		photos:
			known === undefined ||
			(photos.length > 0 && (profile !== undefined || changedPhoto))
				? photos
				: known.photos,
		kept: known?.kept ?? [],
		info:
			profile === undefined
				? (known?.info ?? null)
				: (JSON.parse(JSON.stringify(forKeeping(profile))) as unknown),
		...{ seenAt: now, gone: null, blockedAt: null },
	};
	return known !== undefined &&
		now - known.seenAt < SEEN_EVERY_MS &&
		deepEqual({ ...next, seenAt: 0 }, { ...known, seenAt: 0 })
		? known
		: next;
}

/** Whom to forget: not seen for so long, neither a favorite nor in a chat. */
export function forgettable({
	profiles,
	days,
	chattedWith,
	now,
}: {
	profiles: Iterable<SavedProfile>;
	days: number | null;
	chattedWith: ReadonlySet<number>;
	now: number;
}): SavedProfile[] {
	if (days === null) return [];
	return [...profiles].filter(
		({ id, seenAt, favorite }) =>
			now - seenAt > days * DAY_MS && !favorite && !chattedWith.has(id),
	);
}
