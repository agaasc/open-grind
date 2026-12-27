import z from "zod";

const devicePhraseSchema = z.object({
	/** Null once it was deleted, so that other devices hear of it. */
	text: z.string().nullable(),
	rank: z.number(),
	at: z.number(),
});

/** What an account had on Grindr when it was last used on a device. */
const copySchema = z.object({
	name: z.string().nullable(),
	phrases: z.array(z.object({ id: z.string(), text: z.string() })),
	at: z.number(),
});
export type PhraseCopy = z.infer<typeof copySchema>;

export const phrasesSchema = z.object({
	/** Only on this device, for every account, never sent to Grindr. */
	device: z.record(z.string(), devicePhraseSchema).default({}),
	copies: z.record(z.string(), copySchema).default({}),
});
export type Phrases = z.infer<typeof phrasesSchema>;

export type DevicePhrase = { id: string; text: string };

export const devicePhrases = ({ device }: Phrases): DevicePhrase[] =>
	Object.entries(device)
		.flatMap(([id, { text, rank }]) =>
			text === null ? [] : [{ id, text, rank }],
		)
		.sort((a, b) => a.rank - b.rank)
		.map(({ id, text }) => ({ id, text }));

/** Puts them at the end. One that is there already is not taken twice. */
export function addToDevice({
	phrases,
	texts,
	now,
	newId,
}: {
	phrases: Phrases;
	texts: readonly string[];
	now: number;
	newId: () => string;
}): { phrases: Phrases; added: number } {
	const device = { ...phrases.device };
	const there = new Set(devicePhrases(phrases).map(({ text }) => text));
	let rank = Math.max(-1, ...Object.values(device).map((one) => one.rank));
	let added = 0;
	for (const text of texts) {
		if (there.has(text)) continue;
		there.add(text);
		rank += 1;
		added += 1;
		device[newId()] = { text, rank, at: now };
	}
	return { phrases: { ...phrases, device }, added };
}

export type OtherCopy = PhraseCopy & { profileId: number };

/** What there is to import, the account used last at the top. */
export const otherCopies = (
	{ copies }: Phrases,
	ourProfileId: number,
): OtherCopy[] =>
	Object.entries(copies)
		.map(([profileId, copy]) => ({ ...copy, profileId: Number(profileId) }))
		.filter(
			({ profileId, phrases }) =>
				profileId !== ourProfileId && phrases.length > 0,
		)
		.sort((a, b) => b.at - a.at);

function later<T extends { at: number }>(
	ours: Record<string, T>,
	theirs: Record<string, T>,
): Record<string, T> {
	const merged = { ...ours };
	for (const [key, their] of Object.entries(theirs)) {
		const our = merged[key];
		if (our === undefined || their.at > our.at) merged[key] = their;
	}
	return merged;
}

/** For each message, and each account, the later word counts. */
export const mergePhrases = (ours: Phrases, theirs: Phrases): Phrases => ({
	device: later(ours.device, theirs.device),
	copies: later(ours.copies, theirs.copies),
});
