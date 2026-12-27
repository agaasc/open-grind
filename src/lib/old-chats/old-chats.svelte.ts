import { extra } from "#lib/extras/extras.svelte.ts";
import { convertFileSrc } from "@tauri-apps/api/core";
import z from "zod";

import {
	type CachedChat,
	type CachedMessage,
	cachedChatSchema,
	faceId,
} from "#lib/chat-cache/model.ts";
import { call } from "#lib/private-history/store.ts";

const recordSchema = z.object({
	account: z.number(),
	record: z.discriminatedUnion("kind", [
		cachedChatSchema,
		z.object({ kind: z.literal("owner"), name: z.string() }),
		z.object({ kind: z.literal("size"), size: z.number() }),
	]),
});

/** An account whose chats can be read here. */
export type OldAccount = {
	id: number;
	name: string;
	size: number;
	/** The one with the newest message first. */
	chats: CachedChat[];
};

export type OldChat = CachedChat & {
	account: number;
	/** Where the copy of his profile photo is, when there is one. */
	saved: string | null;
};

export const newestIn = (chat: CachedChat): number =>
	chat.messages[0]?.at ?? chat.lastActivity;

export function readOldAccounts(records: unknown): OldAccount[] {
	const accounts = new Map<number, OldAccount>();
	if (!Array.isArray(records)) return [];
	for (const one of records) {
		const parsed = recordSchema.safeParse(one);
		if (!parsed.success) continue;
		const { account: id, record } = parsed.data;
		const account = accounts.get(id) ?? {
			id,
			name: "",
			size: 0,
			chats: [],
		};
		accounts.set(id, account);
		if (record.kind === "chat") account.chats.push(record);
		else if (record.kind === "owner") account.name = record.name;
		else account.size = record.size;
	}
	for (const { chats } of accounts.values())
		chats.sort((a, b) => newestIn(b) - newestIn(a));
	return [...accounts.values()].filter(({ chats }) => chats.length > 0);
}

/** Chats of other accounts, to read only. Nothing of them is ever sent. */
class OldChats {
	accounts: OldAccount[] = $state.raw([]);
	#loading: Promise<void> | null = null;

	load(): Promise<void> {
		this.#loading ??= this.reload().catch((error: unknown) => {
			this.#loading = null;
			throw error;
		});
		return this.#loading;
	}

	async reload(): Promise<void> {
		const bytes = await call<ArrayBuffer | number[]>("old_chats_load");
		this.accounts = readOldAccounts(
			JSON.parse(new TextDecoder().decode(new Uint8Array(bytes))),
		);
	}

	account(id: number): OldAccount | undefined {
		return this.accounts.find((account) => account.id === id);
	}

	/** Those of accounts other than the one in use. */
	besides(ourProfileId: number): OldChat[] {
		if (!extra("oldChats")) return [];
		return this.accounts
			.filter(({ id }) => id !== ourProfileId)
			.flatMap(({ id, chats }) =>
				chats.map((chat) => ({
					...chat,
					account: id,
					saved: oldFaceUrl({ ...chat, account: id }),
				})),
			);
	}

	/** Copies what the cache of another account on this device has. */
	async take(options: {
		account: number;
		name: string;
		media: boolean;
		/** Only this one. */
		chat?: string;
	}): Promise<number> {
		const count = z.number().parse(await call("old_chats_take", options));
		await this.reload();
		return count;
	}

	/** All of an account, or one of its chats. */
	async forget(account: number, chat?: string): Promise<void> {
		await call("old_chats_forget", { account, chat });
		await this.reload();
	}
}

export const oldChats = new OldChats();

export const oldChatLink = ({
	account,
	id,
	message,
}: {
	account: number;
	id: string;
	message?: string;
}): string =>
	`/settings/app/backup/chats/${account}/${encodeURIComponent(id)}${
		message === undefined ? "" : `?message=${encodeURIComponent(message)}`
	}`;

/** His profile photo as it was saved with the chat, if it was. */
export const oldFaceUrl = ({
	account,
	face,
}: {
	account: number;
	face?: string;
}): string | null =>
	face === undefined ? null : oldMediaUrl({ account, id: faceId(face) });

export const oldMediaUrl = ({
	account,
	id,
}: {
	account: number;
	id: CachedMessage["id"];
}): string => convertFileSrc(`o${account}-${id}`, "ogmedia");
