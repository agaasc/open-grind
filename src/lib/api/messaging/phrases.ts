import z from "zod";

import { fetchRest } from "#lib/api/transport.ts";

const phraseSchema = z.object({ id: z.string(), text: z.string() });
export type Phrase = z.infer<typeof phraseSchema>;

/** The messages that are saved on the Grindr account. */
export async function getPhrases(): Promise<Phrase[]> {
	const { phrases } = await fetchRest("/v1/chat/phrases").then((res) =>
		res.jsonParsed(z.object({ phrases: z.array(phraseSchema) })),
	);
	return phrases;
}

export async function createPhrase(text: string): Promise<void> {
	await fetchRest("/v1/chat/phrases", {
		method: "POST",
		body: { text },
	}).then((res) => res.assertOk());
}

export async function deletePhrase(id: string): Promise<void> {
	await fetchRest(`/v3/me/prefs/phrases/${encodeURIComponent(id)}`, {
		method: "DELETE",
	}).then((res) => res.assertOk());
}
