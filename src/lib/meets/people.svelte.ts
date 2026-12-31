import { getConversations } from "#lib/chat/conversations-context.svelte.ts";
import { gridState } from "#lib/grid/grid-state.svelte.ts";
import { faceOf } from "#lib/private-history/face.svelte.ts";
import { MeetAt } from "#lib/model/users/profiles.ts";
import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
import { talks } from "#lib/private-history/talking.svelte.ts";
import { savedProfiles } from "#lib/saved-profiles/saved-profiles.svelte.ts";
import { isMyMeets } from "#lib/mymeets/here.ts";
import { knownProfile } from "./known.svelte.ts";
import { blockedPeople, type Presence, prospectsOf } from "./people.ts";

/** What Open Grind told of someone. */
export const contactWith = (profileId: number | null) =>
	profileId === null ? null : (savedProfiles.of(profileId)?.contact ?? null);

const NOWHERE: Presence = { onlineUntil: null, metres: null };

/**
 * What the inbox and Browse last said of where people are, which asks Grindr
 * nothing. Call it while a component starts, for the context of the inbox.
 */
export function presences(): { of: (profileId: number | null) => Presence } {
	if (isMyMeets)
		return {
			of: (profileId) => ({
				onlineUntil: null,
				metres: contactWith(profileId)?.metres ?? null,
			}),
		};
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

/** How someone is shown. */
export const faces = () => faceOf;

/** Whether he can host, as far as his profile or anyone said it. */
export const canHost = (profileId: number | null): boolean =>
	knownProfile(profileId).meetAt?.includes(MeetAt.MyPlace) ?? false;
