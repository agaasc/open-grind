import type { Profile } from "#lib/model/users/profiles.ts";
import type { ProfileOfPerson } from "#lib/private-history/private-history-state.svelte.ts";

export function profileOfPerson(profile: Profile): ProfileOfPerson {
	return {
		profileId: profile.profileId,
		name: profile.displayName,
		photo: profile.medias?.[0]?.mediaHash ?? null,
	};
}
