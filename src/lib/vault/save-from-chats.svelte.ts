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
import { ImportAll } from "./import-all.svelte";
import { vaultKnown } from "./known.svelte";
import { roomFor } from "./store";
import { vault } from "./vault.svelte";

export const chatSaver = new ChatSaver({ vault });

export const importAll = new ImportAll({
	...{ vault, known: vaultKnown, room: roomFor },
});

// Its chats belong to the account that is signed in.
registerAccountCache({
	reset: () => {
		chatSaver.stop();
		importAll.stop();
		importAll.dismiss();
	},
});

/** Looks through every chat and says how much it is. Saves nothing yet. */
export async function countAll(account: number): Promise<void> {
	try {
		await whileWorking("added.vault.title", async () => {
			await oldChats
				.load()
				.catch((error: unknown) => console.error(error));
			await importAll.count({
				chats: chatCache()?.chats ?? [],
				...{ old: savableOldChats(), account },
			});
		});
	} catch (error) {
		console.error(error);
		toast.error(describeVaultError(error));
	}
}

export async function saveAll(): Promise<void> {
	try {
		await whileWorking("added.vault.title", async () => {
			const result = await importAll.save();
			if (result !== null) chatSaver.result = result;
		});
	} catch (error) {
		console.error(error);
		toast.error(describeVaultError(error));
	}
}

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
