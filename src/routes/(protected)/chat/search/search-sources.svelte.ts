import { chatCache } from "#lib/chat-cache/chat-cache.svelte.ts";
import { newestAt } from "#lib/chat-cache/chat-cache-state.svelte.ts";
import { givenTo, nameBehind, nameFor } from "#lib/details/details.svelte.ts";
import { gridState } from "#lib/grid/grid-state.svelte.ts";
import { getTapsState } from "#lib/interest/taps-state.svelte.ts";
import {
	previewIsUserText,
	previewLabel,
} from "#lib/model/messaging/message-preview.ts";
import { oldChats } from "#lib/old-chats/old-chats.svelte.ts";
import { aboutTexts } from "#lib/search/about-texts.svelte.ts";
import type { ConversationsState } from "#lib/chat/conversations-state.svelte.ts";
import type { Person, SearchedChat } from "#lib/search/find.ts";

/** Found by our name for him and by the one on Grindr. */
export const called = (profileId: number | null | undefined, name: string) => ({
	name: nameFor(profileId, name) ?? "",
	also: nameBehind(profileId, name),
});

/** The chats of the inbox and the cache together. */
export function searchedChats(
	conversations: ConversationsState,
	ourProfileId: number,
): SearchedChat[] {
	// eslint-disable-next-line svelte/prefer-svelte-reactivity -- built and read in one go
	const chats = new Map<string, SearchedChat>();
	for (const chat of chatCache()?.chats ?? []) {
		chats.set(chat.id, {
			id: chat.id,
			...called(chat.profileId, chat.name),
			profileId: chat.profileId,
			photo: chat.photo,
			at: newestAt(chat),
			preview: chat.messages[0]?.text ?? null,
		});
	}
	for (const chat of oldChats.besides(ourProfileId)) {
		chats.set(`${chat.account} ${chat.id}`, {
			id: chat.id,
			...called(chat.profileId, chat.name),
			profileId: chat.profileId,
			photo: chat.photo,
			at: newestAt(chat),
			preview: chat.messages[0]?.text ?? null,
			account: chat.account,
			saved: chat.saved,
		});
	}
	for (const { data } of conversations.entries) {
		chats.set(data.conversationId, {
			id: data.conversationId,
			...called(data.participants[0]?.profileId, data.name),
			profileId: data.participants[0]?.profileId,
			photo: data.participants[0]?.primaryMediaHash ?? null,
			at: data.lastActivityTimestamp,
			preview: previewIsUserText(data.preview)
				? previewLabel(data.preview)
				: null,
		});
	}
	return [...chats.values()];
}

/** Everyone the app has loaded a name of. */
export function searchedPeople({
	conversations,
	ourProfileId,
}: {
	conversations: ConversationsState;
	ourProfileId: number;
}): Person[] {
	// eslint-disable-next-line svelte/prefer-svelte-reactivity -- built and read in one go
	const people = new Map<number, Person>();
	const add = (person: Omit<Person, "about">) => {
		if (person.id === ourProfileId) return;
		const known = people.get(person.id);
		people.set(person.id, {
			id: person.id,
			name: person.name || (known?.name ?? ""),
			photo: person.photo ?? known?.photo ?? null,
			age: person.age ?? known?.age ?? null,
			distance: person.distance ?? known?.distance ?? null,
			about: aboutTexts.get(person.id),
		});
	};
	for (const { profileId, name, photo } of chatCache()?.chats ?? []) {
		if (profileId !== null)
			add({ id: profileId, name, photo, age: null, distance: null });
	}
	for (const { data } of conversations.entries) {
		const [participant] = data.participants;
		if (participant === undefined) continue;
		add({
			id: participant.profileId,
			name: data.name,
			photo: participant.primaryMediaHash ?? null,
			age: null,
			distance: participant.distanceMetres ?? null,
		});
	}
	for (const tap of getTapsState(ourProfileId).taps) {
		add({
			id: tap.profileId,
			name: tap.displayName ?? "",
			photo: tap.profileImageMediaHash ?? null,
			age: null,
			distance: tap.distance ?? null,
		});
	}
	for (const profile of gridState.profiles) {
		if (profile.type !== "rendered") continue;
		add({
			id: profile.id,
			name: profile.displayName ?? "",
			photo: profile.profilePhotosHashes?.[0] ?? null,
			age: profile.age ?? null,
			distance: profile.distance,
		});
	}
	return [...people.values()].map((person) => ({
		...person,
		...called(person.id, person.name),
		age: givenTo(person.id).age ?? person.age,
	}));
}
