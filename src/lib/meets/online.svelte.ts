import { SvelteMap } from "svelte/reactivity";

import { getProfile } from "#lib/api/users/profiles.ts";
import { isMyMeets } from "#lib/mymeets/here.ts";
import type { Person } from "#lib/private-history/model.ts";

/** A few at a time, and nobody again before this. */
const MOST_AT_ONCE = 5;
const AGAIN_MS = 10 * 60_000;
const BETWEEN_MS = 1_500;

const seen = new SvelteMap<number, number | null>();
const askedAt = new Map<number, number>();
let asking = false;

/** Until when he is online, as Grindr said when it was asked here. */
export const askedOnline = (profileId: number | null): number | null =>
	profileId === null ? null : (seen.get(profileId) ?? null);

/**
 * Asks Grindr whether those he wants again are online, one after another. The
 * inbox and Browse know it of most others.
 */
export async function askWhoIsOnline(
	people: readonly Pick<Person, "profileId">[],
	goesOn: () => boolean,
): Promise<void> {
	if (asking || isMyMeets) return;
	asking = true;
	try {
		const now = Date.now();
		const next = people
			.flatMap(({ profileId }) => (profileId === null ? [] : [profileId]))
			.filter((id) => now - (askedAt.get(id) ?? 0) > AGAIN_MS)
			.sort((a, b) => (askedAt.get(a) ?? 0) - (askedAt.get(b) ?? 0))
			.slice(0, MOST_AT_ONCE);
		for (const id of next) {
			if (!goesOn()) return;
			askedAt.set(id, Date.now());
			try {
				seen.set(id, (await getProfile(id)).onlineUntil ?? null);
			} catch (error) {
				// Gone or blocked, so he is not online for us.
				console.warn(error);
			}
			await new Promise((resolve) => setTimeout(resolve, BETWEEN_MS));
		}
	} finally {
		asking = false;
	}
}
