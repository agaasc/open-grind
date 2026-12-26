import z from "zod";

export const NETWORKS = [
	...(["instagram", "telegram", "snapchat", "x", "tiktok"] as const),
	...(["facebook", "whatsapp", "viber", "other"] as const),
] as const;
const networkSchema = z.enum(NETWORKS);
export type Network = z.infer<typeof networkSchema>;

const accountSchema = z.object({
	network: networkSchema,
	/** A name, a link for other places, a phone number for the last two. */
	handle: z.string(),
});
export type SocialAccount = z.infer<typeof accountSchema>;

const givenSchema = z.object({
	accounts: z.array(accountSchema),
	/** What he does not want to be offered again. */
	declined: z.array(accountSchema).default([]),
	at: z.number(),
	/** As the app last saw him. */
	name: z.string().nullable(),
	photo: z.string().nullable(),
});

/** Social accounts by profile. The same for all accounts of ours. */
export const socialsSchema = z.record(z.string(), givenSchema);
export type Socials = z.infer<typeof socialsSchema>;

/** For each person the later word counts. */
export function mergeSocials(ours: Socials, theirs: Socials): Socials {
	const merged = { ...ours };
	for (const [profileId, given] of Object.entries(theirs)) {
		const known = merged[profileId];
		if (known === undefined || given.at > known.at)
			merged[profileId] = given;
	}
	return merged;
}

export const sameAccount = (one: SocialAccount, other: SocialAccount) =>
	one.network === other.network &&
	one.handle.toLowerCase() === other.handle.toLowerCase();
