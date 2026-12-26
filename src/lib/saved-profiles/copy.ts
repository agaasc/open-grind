import type { Profile } from "#lib/model/users/profiles.ts";

let read: ((profileId: number) => Profile | null) | null = null;

/** Set once the app keeps profiles, so they open the same without. */
export function readCopiesWith(next: typeof read): void {
	read = next;
}

/** His profile as it was last seen, to show while Grindr is asked. */
export const savedCopy = (profileId: number): Profile | null =>
	read?.(profileId) ?? null;
