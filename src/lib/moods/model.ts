import z from "zod";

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
});
export type Looks = z.infer<typeof looksSchema>;

export const moodSchema = looksSchema.extend({
	id: z.string(),
	name: z.string(),
});
export type Mood = z.infer<typeof moodSchema>;

/** The moods of each account, by its profile. */
export const moodsSchema = z.record(z.string(), z.array(moodSchema));
export type Moods = z.infer<typeof moodsSchema>;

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
}: Looks) => ({
	photos,
	displayName: displayName.trim(),
	aboutMe: aboutMe.trim(),
	sexualPosition,
	lookingFor: lookingFor.toSorted((a, b) => a - b),
	profileTags: profileTags.toSorted(),
});

/** Whether the profile looks like this already. */
export function isWorn({
	looks,
	profile,
}: {
	looks: Looks;
	profile: Profile;
}): boolean {
	const now = looksOf(profile);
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
	return {
		displayName: looks.displayName.trim() || null,
		aboutMe: looks.aboutMe.trim() || null,
		sexualPosition: looks.sexualPosition,
		lookingFor: looks.lookingFor,
		profileTags: looks.profileTags,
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
