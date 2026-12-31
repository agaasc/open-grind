import z from "zod";

const shownSchema = z.object({
	/** People and meets it shows with as well. */
	with: z.array(z.string()),
	/** Taken away from the one it was added to, and still kept there. */
	without: z.array(z.string()).default([]),
	at: z.number(),
});
export type Shown = z.infer<typeof shownSchema>;

/** What Open Grind and MyMeets tell each other, next to the records. */
export const togetherSchema = z.object({
	/** MyMeets sends the reminders, where it is installed. */
	reminders: z
		.object({ byMyMeets: z.boolean(), at: z.number() })
		.default({ byMyMeets: true, at: 0 }),
	/** By the id of a photo or video, wherever that one is kept. */
	shown: z.record(z.string(), shownSchema).default({}),
});
export type Together = z.infer<typeof togetherSchema>;

/** For each photo, and for the reminders, the later word counts. */
export function mergeTogether(ours: Together, theirs: Together): Together {
	const shown = { ...ours.shown };
	for (const [id, their] of Object.entries(theirs.shown)) {
		const our = shown[id];
		if (our === undefined || their.at > our.at) shown[id] = their;
	}
	return {
		reminders:
			theirs.reminders.at > ours.reminders.at
				? theirs.reminders
				: ours.reminders,
		shown,
	};
}

const NOWHERE: Shown = { with: [], without: [], at: 0 };

/** Shows a photo with this person or meet, or takes it away from there. */
export function showWith({
	together,
	media,
	id,
	on,
	owner,
	now,
}: {
	together: Together;
	media: string;
	id: string;
	on: boolean;
	/** In whose album it lies, which needs no word that it shows there. */
	owner: string | null;
	now: number;
}): Together {
	const known = together.shown[media] ?? NOWHERE;
	const others = known.with.filter((one) => one !== id);
	const without = known.without.filter((one) => one !== id);
	const next: Shown = {
		with: on && id !== owner ? [...others, id] : others,
		without: !on && id === owner ? [...without, id] : without,
		at: Math.max(now, known.at + 1),
	};
	return { ...together, shown: { ...together.shown, [media]: next } };
}
