import { toast } from "svelte-sonner";

import { registerAccountCache } from "#lib/api/account-caches.ts";
import { whileWorking } from "#lib/keep-alive/keep-alive.svelte.ts";
import { chatCache } from "#lib/chat-cache/chat-cache.svelte.ts";
import { oldChats } from "#lib/old-chats/old-chats.svelte.ts";
import {
	ChatSaver,
	type ChatToSave,
	oldChatsToSave,
	type SaveKind,
} from "./chat-saver.svelte";
import { describeVaultError } from "./describe";
import { vault } from "./vault.svelte";

export const chatSaver = new ChatSaver({ vault });

// Its chats belong to the account that is signed in.
registerAccountCache({ reset: () => chatSaver.stop() });

/** The chats brought from other accounts, with something to save. */
export const savableOldChats = (profileId?: number): ChatToSave[] =>
	oldChatsToSave({
		...{ accounts: oldChats.accounts, profileId },
		known: new Set((chatCache()?.chats ?? []).map(({ id }) => id)),
	});

/** Runs on while the person does something else. */
export async function saveFromChats(job: {
	chats: readonly ChatToSave[];
	kinds: ReadonlySet<SaveKind>;
}): Promise<void> {
	try {
		await whileWorking("added.vault.title", () => chatSaver.run(job));
	} catch (error) {
		console.error(error);
		toast.error(describeVaultError(error));
	}
}
