import { accountScoped } from "#lib/api/account-caches.ts";
import { PhrasesState } from "./phrases-state.svelte";

const START_DELAY_MS = 6000;

export const phrasesOf = accountScoped(
	(ourProfileId) => new PhrasesState(ourProfileId),
);

/** Takes the copy for the other accounts shortly after launch. */
export function copyPhrases(ourProfileId: number): () => void {
	const timer = setTimeout(
		() => void phrasesOf(ourProfileId).load(),
		START_DELAY_MS,
	);
	return () => clearTimeout(timer);
}
