import type { CachedChat, CachedMessage } from "#lib/chat-cache/model.ts";
import { isWithin, type Period } from "./period";
import { fold, matchText, snippet, type TextMatch } from "./match";

export type SearchedChat = {
	id: string;
	name: string;
	photo: string | null;
	at: number;
	preview: string | null;
	/** The other account it belongs to, for a chat that can only be read. */
	account?: number;
	/** Where the copy of his profile photo is, when one was saved. */
	saved?: string | null;
};

type SearchableChat = CachedChat & Pick<SearchedChat, "account" | "saved">;

export type ChatHit = SearchedChat & {
	nameMatch: TextMatch | null;
	previewMatch: TextMatch | null;
};

export type MessageHit = {
	chat: Pick<SearchedChat, "id" | "name" | "photo" | "account" | "saved">;
	message: CachedMessage;
	match: TextMatch;
};

export type Person = {
	id: number;
	name: string;
	photo: string | null;
	age: number | null;
	distance: number | null;
	about: string | null;
};

export type PersonHit = Person & {
	nameMatch: TextMatch | null;
	aboutMatch: TextMatch | null;
};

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
			previewMatch:
				chat.preview === null ? null : matchText(chat.preview, needle),
		}))
		.filter(({ nameMatch, previewMatch }) => nameMatch ?? previewMatch)
		.sort(
			(a, b) =>
				Number(b.nameMatch !== null) - Number(a.nameMatch !== null) ||
				b.at - a.at,
		);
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
		const { id, name, photo, account, saved } = chat;
		return [
			{
				chat: { id, name, photo, account, saved },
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
				aboutMatch: about && snippet(about),
			};
		})
		.filter(({ nameMatch, aboutMatch }) => nameMatch ?? aboutMatch)
		.sort(
			(a, b) =>
				Number(b.nameMatch !== null) - Number(a.nameMatch !== null) ||
				(a.distance ?? Infinity) - (b.distance ?? Infinity),
		);
}
