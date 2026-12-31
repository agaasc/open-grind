import { nameFor, ownNameOf } from "#lib/details/details.svelte.ts";
import { type LinkedProfile, linkedProfiles } from "./linked-profile";
import type { Person } from "./model";

const linked = $derived(linkedProfiles());

export type Face = {
	name: string;
	photo: string | null;
	/** The copy on this device, once Grindr has no photo of him to show. */
	saved: string | null;
};

/** What this device knows of a linked profile. */
export const linkedTo = (
	profileId: number | null | undefined,
): LinkedProfile | null =>
	profileId === null || profileId === undefined ? null : linked(profileId);

/**
 * How someone is shown, the same everywhere: the name given to him here, the
 * one in the journal, or else the last one known from Grindr.
 */
export function faceOf({
	person,
	profileId = person?.profileId,
}: {
	person: Pick<Person, "name" | "photo" | "profileId"> | null | undefined;
	profileId?: number | null;
}): Face {
	const known = linkedTo(profileId);
	return {
		name:
			ownNameOf(profileId) ||
			person?.name ||
			nameFor(profileId, known?.name) ||
			"",
		photo: known?.photo ?? person?.photo ?? null,
		saved: known !== null && known.gone !== null ? known.face : null,
	};
}

export const nameOfPerson = (
	person: Pick<Person, "name" | "photo" | "profileId"> | null | undefined,
): string => faceOf({ person }).name;
