import {
	preferencesSnapshot,
	setPreferences,
} from "#lib/app-data/preferences.svelte.ts";
import { chatCache } from "#lib/chat-cache/chat-cache.svelte.ts";
import { newestAt } from "#lib/chat-cache/chat-cache-state.svelte.ts";
import type { CachedChat } from "#lib/chat-cache/model.ts";
import { getRegionalSettings } from "#lib/i18n/index.ts";
import { oldChats } from "#lib/old-chats/old-chats.svelte.ts";
import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
import { type FoundNumber, numbersFrom } from "./find";
import type { PhoneOwner, Phones } from "./model";
import { likelyCodes, sameNumber } from "./number";

const phones = (): Phones => preferencesSnapshot().phones ?? {};

const inJournal = (profileId: number): string | null =>
	(privateHistory.open && privateHistory.person(profileId)?.phone) || null;

/** The one from the journal only while that is open. */
export const phoneOf = (profileId: number): string | null =>
	phones()[profileId]?.number ?? inJournal(profileId);

/** Whether to offer what he sent in the chat. */
export const wantsPhone = (profileId: number): boolean =>
	phones()[profileId] === undefined && inJournal(profileId) === null;

export type PhoneChoice = { owner: PhoneOwner; number: string | null };

export async function savePhones(
	choices: readonly PhoneChoice[],
): Promise<void> {
	const changed = Object.fromEntries(
		choices.map(({ owner: { profileId, name, photo }, number }) => [
			profileId,
			{ number, name, photo, at: Date.now() },
		]),
	);
	await setPreferences({ phones: { ...phones(), ...changed } });
	if (!privateHistory.open) return;
	for (const { owner, number } of choices) {
		const person = privateHistory.person(owner.profileId);
		if (person === null || person.phone === (number ?? "")) continue;
		await privateHistory.updatePerson({
			id: person.id,
			details: { phone: number ?? "" },
		});
	}
}

/** Codes to offer for a number without one. */
export function codesToOffer(): string[] {
	const numbers = Object.values(phones()).flatMap(({ number }) =>
		number === null ? [] : [number],
	);
	let region: string | null = null;
	try {
		region = new Intl.Locale(getRegionalSettings().locale).region ?? null;
	} catch {
		// Without one there is only nothing to offer.
	}
	return likelyCodes({ numbers, region });
}

export const chatsOf = (ourProfileId: number): CachedChat[] => [
	...(chatCache()?.chats ?? []),
	...oldChats.besides(ourProfileId),
];

/** The chats with one person that are saved here. */
export const chatsWith = ({
	profileId,
	ourProfileId,
}: {
	profileId: number;
	ourProfileId: number;
}): CachedChat[] =>
	chatsOf(ourProfileId).filter((chat) => chat.profileId === profileId);

/** What he sent in the chats that are saved here. */
export const sentBy = ({
	profileId,
	ourProfileId,
}: {
	profileId: number;
	ourProfileId: number;
}): FoundNumber[] =>
	numbersFrom(
		chatsWith({ profileId, ourProfileId }).flatMap(
			({ messages }) => messages,
		),
	);

export type FoundPhone = FoundNumber & {
	owner: PhoneOwner;
	/** Another one that is saved for him already. */
	saved: string | null;
};

/** Everyone's numbers that are not saved yet. */
export function findAll(ourProfileId: number): {
	chats: number;
	found: FoundPhone[];
} {
	const people = new Map<number, CachedChat[]>();
	const chats = chatsOf(ourProfileId);
	for (const chat of chats) {
		if (chat.profileId === null || chat.profileId === ourProfileId)
			continue;
		const known = people.get(chat.profileId);
		if (known) known.push(chat);
		else people.set(chat.profileId, [chat]);
	}
	const found = [...people].flatMap(([profileId, his]) => {
		const saved = phoneOf(profileId);
		// He wants none for this person.
		if (saved === null && phones()[profileId] !== undefined) return [];
		const [newest] = his.toSorted((a, b) => newestAt(b) - newestAt(a));
		const { name = null, photo = null } = newest ?? {};
		return numbersFrom(his.flatMap(({ messages }) => messages))
			.filter(({ number }) => !saved || !sameNumber(number, saved))
			.map((one) => ({
				...one,
				saved,
				owner: { profileId, name, photo },
			}));
	});
	return {
		chats: chats.length,
		found: found.sort(
			(a, b) => Number(b.sure) - Number(a.sure) || b.at - a.at,
		),
	};
}
