import { SvelteMap } from "svelte/reactivity";

const keyOf = (profileId: number) => `chosen-mood:${profileId}`;
const known = new SvelteMap<number, string | null>();

/**
 * The mood he put on last. One that only looks like the profile, as every new
 * one does at first, was never chosen.
 */
export function chosenMood(profileId: number): string | null {
	return known.has(profileId)
		? (known.get(profileId) ?? null)
		: localStorage.getItem(keyOf(profileId));
}

export function chooseMood(profileId: number, id: string | null): void {
	known.set(profileId, id);
	if (id === null) localStorage.removeItem(keyOf(profileId));
	else localStorage.setItem(keyOf(profileId), id);
}
