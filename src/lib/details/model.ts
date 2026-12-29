import z from "zod";

const ids = z.array(z.number());

/** The middle in parts of the picture, and how far into it. */
const cropSchema = z.object({
	x: z.number(),
	y: z.number(),
	zoom: z.number(),
});
export type Crop = z.infer<typeof cropSchema>;

/** Copies of its own, both as base64, so that no vault has to be open. */
const ownPictureSchema = z.object({
	full: z.string(),
	/** The square for lists and chats. */
	face: z.string(),
	crop: cropSchema,
});
export type OwnPicture = z.infer<typeof ownPictureSchema>;

/** What Edit Profile has, in the shape of a profile, and a picture. */
export const givenDetailsSchema = z
	.object({
		displayName: z.string(),
		age: z.number(),
		sexualPosition: z.number(),
		height: z.number(),
		weight: z.number(),
		bodyType: z.number(),
		profileTags: z.array(z.string()),
		aboutMe: z.string(),
		genders: ids,
		pronouns: ids,
		grindrTribes: ids,
		ethnicity: z.number(),
		relationshipStatus: z.number(),
		lookingFor: ids,
		meetAt: ids,
		nsfw: z.number(),
		tribesImInto: ids,
		hivStatus: z.number(),
		lastTestedDate: z.number(),
		sexualHealth: ids,
		vaccines: ids,
		picture: ownPictureSchema,
	})
	.partial();
export type GivenDetails = z.infer<typeof givenDetailsSchema>;
/** Those that are told in words. */
export type DetailKey = Exclude<keyof GivenDetails, "picture">;

const ownDetailsSchema = z.object({
	given: givenDetailsSchema,
	/** When each was last given or taken back. */
	at: z.record(z.string(), z.number()),
	/** Names that he does not want to be offered again. */
	declined: z.array(z.string()).default([]),
	/** What was found in the chat and is not to be offered again. */
	passed: z.array(z.string()).optional(),
	/** As the app last saw him. */
	name: z.string().nullable(),
	photo: z.string().nullable(),
});
export type OwnDetails = z.infer<typeof ownDetailsSchema>;

/** What we know of others, by profile. The same for all accounts of ours. */
export const detailsSchema = z.record(z.string(), ownDetailsSchema);
export type Details = z.infer<typeof detailsSchema>;

/** Null takes one back. */
export type DetailChanges = {
	[Key in keyof GivenDetails]?: GivenDetails[Key] | null;
};

export function applyChanges({
	known,
	changes,
	now,
}: {
	known: Pick<OwnDetails, "given" | "at">;
	changes: DetailChanges;
	now: number;
}): Pick<OwnDetails, "given" | "at"> {
	const given: Record<string, unknown> = { ...known.given };
	const at = { ...known.at };
	for (const [key, value] of Object.entries(changes)) {
		if (value === undefined) continue;
		if (value === null) delete given[key];
		else given[key] = value;
		at[key] = now;
	}
	return { given: givenDetailsSchema.parse(given), at };
}

export const withPassed = (
	passed: readonly string[],
): Pick<OwnDetails, "passed"> =>
	passed.length === 0 ? {} : { passed: [...new Set(passed)] };

/** For each detail the later word counts, so two devices add to each other. */
export function mergeDetails(ours: Details, theirs: Details): Details {
	const merged = { ...ours };
	for (const [profileId, their] of Object.entries(theirs)) {
		const our = merged[profileId];
		if (our === undefined) {
			merged[profileId] = their;
			continue;
		}
		const given: Record<string, unknown> = { ...our.given };
		const at = { ...our.at };
		for (const [key, when] of Object.entries(their.at)) {
			if (when <= (at[key] ?? -1)) continue;
			at[key] = when;
			const value = their.given[key as keyof GivenDetails];
			if (value === undefined) delete given[key];
			else given[key] = value;
		}
		merged[profileId] = {
			...our,
			given: givenDetailsSchema.parse(given),
			at,
			declined: [...new Set([...our.declined, ...their.declined])],
			...withPassed([...(our.passed ?? []), ...(their.passed ?? [])]),
		};
	}
	return merged;
}

export const MAX_NAME = 40;
