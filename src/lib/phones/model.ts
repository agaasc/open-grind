import z from "zod";

const givenSchema = z.object({
	/** Null when he wants none for this person, so nothing is offered again. */
	number: z.string().nullable(),
	at: z.number(),
	/** As the app last saw him. */
	name: z.string().nullable(),
	photo: z.string().nullable(),
});

/** Phone numbers by profile. The same for all accounts. */
export const phonesSchema = z.record(z.string(), givenSchema);
export type Phones = z.infer<typeof phonesSchema>;

export type PhoneOwner = {
	profileId: number;
	name: string | null;
	photo: string | null;
};

/** For each person the later word counts. */
export function mergePhones(ours: Phones, theirs: Phones): Phones {
	const merged = { ...ours };
	for (const [profileId, given] of Object.entries(theirs)) {
		const known = merged[profileId];
		if (known === undefined || given.at > known.at)
			merged[profileId] = given;
	}
	return merged;
}
