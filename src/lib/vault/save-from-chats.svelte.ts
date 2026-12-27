import { toast } from "svelte-sonner";

import { registerAccountCache } from "#lib/api/account-caches.ts";
import { whileWorking } from "#lib/keep-alive/keep-alive.svelte.ts";
import { ChatSaver, type ChatToSave, type SaveKind } from "./chat-saver.svelte";
import { describeVaultError } from "./describe";
import { vault } from "./vault.svelte";

export const chatSaver = new ChatSaver({ vault });

// Its chats belong to the account that is signed in.
registerAccountCache({ reset: () => chatSaver.stop() });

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
