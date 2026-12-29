import { getConversations } from "#lib/chat/conversations-context.svelte.ts";
import { nameFor } from "#lib/details/details.svelte.ts";
import { gridState } from "#lib/grid/grid-state.svelte.ts";
import { linkedProfiles } from "#lib/private-history/linked-profile.ts";
import { MeetAt } from "#lib/model/users/profiles.ts";
import type { Person } from "#lib/private-history/model.ts";
import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
import { talks } from "#lib/private-history/talking.svelte.ts";
import { savedProfiles } from "#lib/saved-profiles/saved-profiles.svelte.ts";
import { knownProfile } from "./known.svelte.ts";
import { blockedPeople, type Presence, prospectsOf } from "./people.ts";

const NOWHERE: Presence = { onlineUntil: null, metres: null };

/**
 * What the inbox and Browse last said of where people are, which asks Grindr
 * nothing. Call it while a component starts, for the context of the inbox.
 */
export function presences(): { of: (profileId: number | null) => Presence } {
	const conversations = getConversations();
	const inInbox = $derived(
		new Map(
			conversations.entries.flatMap(({ data }) =>
				data.participants.map((participant) => [
					participant.profileId,
					{
						onlineUntil:
							data.onlineUntil ?? participant.onlineUntil ?? null,
						metres: participant.distanceMetres ?? null,
					},
				]),
			),
		),
	);
	return {
		of(profileId) {
			if (profileId === null) return NOWHERE;
			const tile = gridState.profileById(profileId);
			const chat = inInbox.get(profileId) ?? NOWHERE;
			if (tile?.type !== "rendered") return chat;
			return {
				onlineUntil:
					Math.max(tile.onlineUntil ?? 0, chat.onlineUntil ?? 0) ||
					null,
				metres: tile.distance ?? chat.metres,
			};
		},
	};
}

export const prospects = () =>
	prospectsOf({
		people: privateHistory.people,
		isPlanned: (person) => privateHistory.isPlanned(person),
		hasMet: (person) => privateHistory.hasMet(person),
		talks: talks(),
		now: Date.now(),
	});

export const blocked = () =>
	blockedPeople({
		people: privateHistory.people,
		blocks: Object.values(privateHistory.settings.blocks).flat(),
		saved: savedProfiles.all,
	});

/** How someone is shown, from the journal or else from this device. */
export function faces(): (who: {
	person: Person | null;
	profileId: number | null;
}) => { name: string; photo: string | null } {
	const linked = linkedProfiles();
	return ({ person, profileId }) => {
		const known = profileId === null ? null : linked(profileId);
		const given =
			profileId === null
				? null
				: nameFor(profileId, known?.name ?? person?.name ?? null);
		return {
			name: person?.name || given || "",
			photo: known?.photo ?? person?.photo ?? null,
		};
	};
}

/** Whether he can host, as far as his profile or anyone said it. */
export const canHost = (profileId: number | null): boolean =>
	knownProfile(profileId).meetAt?.includes(MeetAt.MyPlace) ?? false;
