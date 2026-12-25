import z from "zod";

const movedPersonSchema = z.object({
	id: z.number(),
	name: z.string().default(""),
	photo: z.string().nullable().default(null),
	note: z.string().default(""),
	phone: z.string().default(""),
});
export type MovedPerson = z.infer<typeof movedPersonSchema>;

/** The favorites of one account, as they were when they were listed. */
export const favoritesListSchema = z.object({
	kind: z.literal("favorites"),
	from: z.number(),
	at: z.number(),
	people: z.array(movedPersonSchema),
});
export type FavoritesList = z.infer<typeof favoritesListSchema>;

export const outcomes = ["added", "already", "waiting", "failed"] as const;
export type Outcome = (typeof outcomes)[number];

export const stopReasons = [
	/** The first few are in, so that he can look at how it went. */
	"tested",
	"paused",
	/** Grindr asks to slow down or refuses in a row. */
	"refused",
	"offline",
] as const;
export type StopReason = (typeof stopReasons)[number];

export const transferSchema = z.object({
	list: favoritesListSchema.nullable().default(null),
	/** The account they are added to, null before the start. */
	into: z.number().nullable().default(null),
	done: z.record(z.string(), z.enum(outcomes)).default({}),
	stopped: z.enum(stopReasons).nullable().default("paused"),
	tested: z.boolean().default(false),
	/** How many were asked for on which day. */
	day: z.string().default(""),
	today: z.number().default(0),
});
export type Transfer = z.infer<typeof transferSchema>;

export const TEST_SIZE = 5;
export const PER_DAY = 40;

/** Those with a phone or note first, they are the hardest to find again. */
export function inOrder(people: readonly MovedPerson[]): MovedPerson[] {
	const weight = ({ note, phone }: MovedPerson) =>
		(phone === "" ? 0 : 2) + (note === "" ? 0 : 1);
	return people.toSorted((a, b) => weight(b) - weight(a));
}

export function countOutcomes(transfer: Transfer): Record<Outcome, number> {
	const counts = { added: 0, already: 0, waiting: 0, failed: 0 };
	for (const outcome of Object.values(transfer.done)) counts[outcome] += 1;
	return counts;
}
