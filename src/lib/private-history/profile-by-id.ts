import { getProfiles } from "#lib/api/users/profiles.ts";
import { chatCache } from "#lib/chat-cache/chat-cache.svelte.ts";
import { oldChats } from "#lib/old-chats/old-chats.svelte.ts";
import { isMyMeets } from "#lib/mymeets/here.ts";
import { savedProfiles } from "#lib/saved-profiles/saved-profiles.svelte.ts";
import type { ProfileOfPerson } from "./private-history-state.svelte";

/** A pasted profile ID, or null for anything else, such as a name. */
export function readProfileId(text: string): number | null {
	const [, digits] = /^\s*(\d{4,12})\s*$/.exec(text) ?? [];
	return digits === undefined ? null : Number(digits);
}

/**
 * Who has this ID. Null when neither Grindr nor the chats say, which is no
 * reason not to use it: someone may be gone, blocked, or far away.
 */
export async function profileById(
	profileId: number,
): Promise<ProfileOfPerson | null> {
	if (isMyMeets) {
		const saved = savedProfiles.of(profileId);
		return (
			saved && {
				...{ profileId, name: saved.name },
				photo: saved.photos[0] ?? null,
			}
		);
	}
	const [profile] = await getProfiles([profileId]).catch((error: unknown) => {
		console.error(error);
		return [];
	});
	const chats = [
		...(chatCache()?.chats ?? []),
		...oldChats.accounts.flatMap((account) => account.chats),
	];
	const chat = chats.find((one) => one.profileId === profileId);
	if (profile === undefined && chat === undefined) return null;
	return {
		profileId,
		name: profile?.displayName || chat?.name || null,
		photo: profile?.medias[0]?.mediaHash ?? chat?.photo ?? null,
	};
}
