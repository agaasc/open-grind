import type { CachedChat, CachedMessage } from "#lib/chat-cache/model.ts";
import { isWithin, type Period } from "./period";
import { fold, matchText, snippet, type TextMatch } from "./match";

export type SearchedChat = {
	id: string;
	name: string;
	/** The name on Grindr behind the one we gave him. */
	also?: string | null;
	/** Who it is with, for the picture we gave him. */
	profileId?: number | null | undefined;
	photo: string | null;
	at: number;
	preview: string | null;
	/** The other account it belongs to, for a chat that can only be read. */
	account?: number;
	/** Where the copy of his profile photo is, when one was saved. */
	saved?: string | null;
};

type SearchableChat = CachedChat &
	Pick<SearchedChat, "account" | "saved" | "also" | "profileId">;

export type ChatHit = SearchedChat & {
	nameMatch: TextMatch | null;
	previewMatch: TextMatch | null;
};

export type MessageHit = {
	chat: Pick<
		SearchedChat,
		"id" | "also" | "name" | "photo" | "account" | "saved" | "profileId"
	>;
	message: CachedMessage;
	match: TextMatch;
};

export type Person = {
	id: number;
	name: string;
	also?: string | null;
	photo: string | null;
	age: number | null;
	distance: number | null;
	about: string | null;
};

export type PersonHit = Person & {
	nameMatch: TextMatch | null;
	aboutMatch: TextMatch | null;
};

const isIn = (text: string | null | undefined, needle: string): boolean =>
	Boolean(text && fold(text).includes(needle));

const foldedMessages = new WeakMap<CachedMessage, string>();

function foldedText(message: CachedMessage): string | null {
	if (message.text === null) return null;
	let folded = foldedMessages.get(message);
	if (folded === undefined) {
		folded = fold(message.text);
		foldedMessages.set(message, folded);
	}
	return folded;
}

export function findChats({
	chats,
	needle,
}: {
	chats: readonly SearchedChat[];
	needle: string;
}): ChatHit[] {
	return chats
		.map((chat) => ({
			...chat,
			nameMatch: matchText(chat.name, needle),
			alsoMatches: isIn(chat.also, needle),
			previewMatch:
				chat.preview === null ? null : matchText(chat.preview, needle),
		}))
		.filter(
			({ nameMatch, alsoMatches, previewMatch }) =>
				nameMatch ?? (alsoMatches || previewMatch),
		)
		.sort(
			(a, b) =>
				Number(b.nameMatch !== null || b.alsoMatches) -
					Number(a.nameMatch !== null || a.alsoMatches) ||
				b.at - a.at,
		);
}

/**
 * Every chat with a message from the period, the newest of those first. A word
 * has to be in his name or in one of these messages, which is then the one
 * shown.
 */
export function findChatsIn({
	chats,
	needle,
	period,
}: {
	chats: readonly SearchableChat[];
	needle: string | null;
	period: Period;
}): ChatHit[] {
	return chats
		.flatMap((chat): ChatHit[] => {
			const { id, name, also, photo, account, saved, profileId } = chat;
			const nameMatch = needle === null ? null : matchText(name, needle);
			let newest: CachedMessage | null = null;
			let matching: CachedMessage | null = null;
			for (const message of chat.messages) {
				if (!isWithin(message.at, period)) continue;
				if (newest === null || message.at > newest.at) newest = message;
				if (
					needle !== null &&
					foldedText(message)?.includes(needle) &&
					(matching === null || message.at > matching.at)
				)
					matching = message;
			}
			if (newest === null) return [];
			if (
				needle !== null &&
				!nameMatch &&
				!matching &&
				!isIn(also, needle)
			)
				return [];
			const { at, text: preview } = matching ?? newest;
			const previewMatch =
				needle === null || preview === null
					? null
					: matchText(preview, needle);
			return [
				{
					...{ id, name, also, photo, account, saved, at, preview },
					profileId,
					...{ nameMatch, previewMatch },
				},
			];
		})
		.sort((a, b) => b.at - a.at);
}

const NO_MATCH: TextMatch = { before: "", hit: "", after: "" };

/** Newest first. Only the first `limit` are cut up for showing. Without a
 * needle it is everything from the period, also what has no words. */
export function findMessages({
	chats,
	needle,
	period = null,
	limit,
}: {
	chats: readonly SearchableChat[];
	needle: string | null;
	period?: Period | null;
	limit: number;
}): { hits: MessageHit[]; total: number } {
	const found: {
		chat: SearchableChat;
		message: CachedMessage;
	}[] = [];
	for (const chat of chats) {
		for (const message of chat.messages) {
			if (period !== null && !isWithin(message.at, period)) continue;
			if (needle === null || foldedText(message)?.includes(needle))
				found.push({ chat, message });
		}
	}
	found.sort((a, b) => b.message.at - a.message.at);
	const hits = found.slice(0, limit).flatMap(({ chat, message }) => {
		const match =
			needle === null
				? { ...NO_MATCH, after: message.text ?? "" }
				: matchText(message.text ?? "", needle);
		if (match === null) return [];
		const { id, name, also, photo, account, saved, profileId } = chat;
		return [
			{
				chat: { id, name, also, photo, account, saved, profileId },
				message,
				match: snippet(match),
			},
		];
	});
	return { hits, total: found.length };
}

export function findPeople({
	people,
	needle,
}: {
	people: readonly Person[];
	needle: string;
}): PersonHit[] {
	return people
		.map((person) => {
			const about =
				person.about === null ? null : matchText(person.about, needle);
			return {
				...person,
				nameMatch: matchText(person.name, needle),
				alsoMatches: isIn(person.also, needle),
				aboutMatch: about && snippet(about),
			};
		})
		.filter(
			({ nameMatch, alsoMatches, aboutMatch }) =>
				nameMatch ?? (alsoMatches || aboutMatch),
		)
		.sort(
			(a, b) =>
				Number(b.nameMatch !== null || b.alsoMatches) -
					Number(a.nameMatch !== null || a.alsoMatches) ||
				(a.distance ?? Infinity) - (b.distance ?? Infinity),
		);
}
