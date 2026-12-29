import { givenTo } from "#lib/details/details.svelte.ts";
import type { Profile } from "#lib/model/users/profiles.ts";
import { infoOf } from "#lib/saved-profiles/model.ts";
import { savedProfiles } from "#lib/saved-profiles/saved-profiles.svelte.ts";

/** His profile as it was seen last, and what was noted about him on top. */
export function knownProfile(profileId: number | null): Partial<Profile> {
	if (profileId === null) return {};
	const saved = savedProfiles.of(profileId);
	const { picture: _, ...given } = givenTo(profileId);
	void _;
	return { ...(saved === null ? {} : infoOf(saved)), ...given };
}
