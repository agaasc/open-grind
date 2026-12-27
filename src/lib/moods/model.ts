import z from "zod";

import {
	FilterPosition,
	gridSearchFiltersSchema,
} from "#lib/model/browse/grid/filters.ts";
import type { ProfileUpdate } from "#lib/api/users/profiles.ts";
import type { Profile } from "#lib/model/users/profiles.ts";
import { deepEqual } from "#lib/util/deep-equal.ts";

/** What a mood changes. The rest of the profile stays as it is. */
const looksSchema = z.object({
	photos: z.array(z.string()),
	displayName: z.string(),
	aboutMe: z.string(),
	sexualPosition: z.int().nullable(),
	lookingFor: z.array(z.int()),
	profileTags: z.array(z.string()),
	/** Everything else, for a mood that holds the whole profile. */
	rest: z.record(z.string(), z.unknown()).optional(),
	/** The photos themselves by their hash, to use them in another account. */
	copies: z.record(z.string(), z.string()).optional(),
});
export type Looks = z.infer<typeof looksSchema>;

/** Who the grid shows in a mood. Its other filters stay as they are. */
const gridSchema = gridSearchFiltersSchema.pick({
	positionEnabled: true,
	positions: true,
	ageEnabled: true,
	age: true,
});
export type MoodGrid = z.infer<typeof gridSchema>;

export const moodSchema = looksSchema.extend({
	id: z.string(),
	name: z.string(),
	/** Absent when the mood leaves the filters of the grid alone. */
	grid: gridSchema.optional(),
});
export type Mood = z.infer<typeof moodSchema>;

/** The moods of each account, by its profile. */
export const moodsSchema = z.record(z.string(), z.array(moodSchema));
export type Moods = z.infer<typeof moodsSchema>;

/** Who usually fits, as a start to change. */
export function gridFor(sexualPosition: number | null): MoodGrid {
	const { Top, VersTop, Versatile, VersBottom, Bottom, Side } =
		FilterPosition;
	const FITS: Record<number, MoodGrid["positions"]> = {
		[Bottom]: [Top, VersTop, Versatile],
		[VersBottom]: [Top, VersTop, Versatile],
		[Versatile]: [VersTop, Versatile, VersBottom],
		[VersTop]: [Versatile, VersBottom, Bottom],
		[Top]: [Versatile, VersBottom, Bottom],
		[Side]: [Side],
	};
	const positions = FITS[sexualPosition ?? -1] ?? [];
	return gridSchema.parse({
		positionEnabled: positions.length > 0,
		positions,
	});
}

export const LONGEST_MOOD_NAME = 20;

export function looksOf(profile: Profile): Looks {
	return {
		photos: profile.medias.map(({ mediaHash }) => mediaHash),
		displayName: profile.displayName ?? "",
		aboutMe: profile.aboutMe ?? "",
		sexualPosition: profile.sexualPosition ?? null,
		lookingFor: [...profile.lookingFor],
		profileTags: [...profile.profileTags],
	};
}

const comparable = ({
	photos,
	displayName,
	aboutMe,
	sexualPosition,
	lookingFor,
	profileTags,
	rest,
}: Looks) => ({
	photos,
	displayName: displayName.trim(),
	aboutMe: aboutMe.trim(),
	sexualPosition,
	lookingFor: lookingFor.toSorted((a, b) => a - b),
	profileTags: profileTags.toSorted(),
	...(rest && { rest: inOrder(rest) }),
});

/** Grindr answers lists in an order of its own. */
const inOrder = (rest: object): unknown =>
	JSON.parse(
		JSON.stringify(rest, (_, value: unknown) =>
			Array.isArray(value) ? value.toSorted() : value,
		),
	);

/** What a mood that holds the whole profile has besides its looks. */
export function restOf(profile: Profile): Record<string, unknown> {
	const looks = looksOf(profile);
	return Object.fromEntries(
		Object.entries(profileUpdateFor({ profile, looks })).filter(
			([key]) => !(key in looks),
		),
	);
}

/** The mood once its photos lie in the account under names of their own. */
export function withUploaded(
	mood: Mood,
	uploaded: Readonly<Record<string, string>>,
): Mood {
	const now = (hash: string) => uploaded[hash] ?? hash;
	return {
		...mood,
		photos: mood.photos.map(now),
		...(mood.copies && {
			copies: Object.fromEntries(
				Object.entries(mood.copies).map(([hash, copy]) => [
					now(hash),
					copy,
				]),
			),
		}),
	};
}

export const copySrc = (copy: string): string =>
	`data:image/jpeg;base64,${copy}`;

/** Whether the profile looks like this already. */
export function isWorn({
	looks,
	profile,
}: {
	looks: Looks;
	profile: Profile;
}): boolean {
	const now: Looks = {
		...looksOf(profile),
		...(looks.rest && { rest: restOf(profile) }),
	};
	return deepEqual(
		comparable(
			looks.photos.length === 0
				? { ...looks, photos: now.photos }
				: looks,
		),
		comparable(now),
	);
}

/**
 * Grindr replaces the whole profile, so everything a mood does not change is
 * sent along as it is.
 */
export function profileUpdateFor({
	profile,
	looks,
}: {
	profile: Profile;
	looks: Looks;
}): ProfileUpdate {
	const { instagram, twitter, facebook } = profile.socialNetworks;
	const social = (network: { userId?: string | null } | null | undefined) =>
		network?.userId ? { userId: network.userId } : undefined;
	const texts = {
		displayName: looks.displayName.trim() || null,
		aboutMe: looks.aboutMe.trim() || null,
		sexualPosition: looks.sexualPosition,
		lookingFor: looks.lookingFor,
		profileTags: looks.profileTags,
	};
	return {
		genders: profile.genders ?? [],
		pronouns: profile.pronouns ?? [],
		age: profile.age,
		showAge: profile.showAge,
		showPosition: profile.showPosition,
		height: profile.height,
		weight: profile.weight,
		bodyType: profile.bodyType,
		ethnicity: profile.ethnicity,
		relationshipStatus: profile.relationshipStatus,
		showTribes: profile.showTribes,
		grindrTribes: profile.grindrTribes,
		tribesImInto: profile.tribesImInto ?? [],
		meetAt: profile.meetAt ?? [],
		nsfw: profile.nsfw,
		hivStatus: profile.hivStatus,
		lastTestedDate: profile.lastTestedDate,
		sexualHealth: profile.sexualHealth,
		vaccines: profile.vaccines ?? [],
		socialNetworks: {
			instagram: social(instagram),
			twitter: social(twitter),
			facebook: social(facebook),
		},
		approximateDistance: profile.approximateDistance,
		showDistance: profile.showDistance,
		...looks.rest,
		...texts,
	};
}

/** Leaves out photos that are no longer on Grindr. */
export function photosToWear({
	wanted,
	onGrindr,
}: {
	wanted: readonly string[];
	onGrindr: ReadonlySet<string>;
}): { photos: string[]; gone: number } {
	const photos = wanted.filter((hash) => onGrindr.has(hash));
	return { photos, gone: wanted.length - photos.length };
}
