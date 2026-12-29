import { extra } from "#lib/extras/extras.svelte.ts";
import z from "zod";

import { chatCache } from "#lib/chat-cache/chat-cache.svelte.ts";
import { keepAliveOn } from "#lib/keep-alive/allowed.ts";
import { vaultKnown } from "./known.svelte";
import { nativeVaultStore } from "./store";
import { VaultState } from "./vault-state.svelte";

export const vault = new VaultState({
	store: nativeVaultStore,
	known: vaultKnown,
	senders: () => {
		const senders = new Map(
			(chatCache()?.chats ?? []).flatMap(
				({ profileId, name, messages }) =>
					profileId === null
						? []
						: messages.flatMap(({ id, mine }) =>
								mine
									? []
									: [[id, { profileId, name }] as const],
							),
			),
		);
		return (messageId) => senders.get(messageId) ?? null;
	},
});

const MEMORY = "photo-vault";
const settingsSchema = z.object({
	lockOnLeave: z.boolean().catch(true),
	cover: z.boolean().catch(true),
	sync: z.boolean().catch(false),
	/** Knows that a copy in the Photos app is not protected. */
	warned: z.boolean().catch(false),
});
type VaultSettings = z.infer<typeof settingsSchema>;

function remembered(): VaultSettings {
	try {
		return settingsSchema.parse(
			JSON.parse(localStorage.getItem(MEMORY) ?? "{}"),
		);
	} catch {
		return settingsSchema.parse({});
	}
}

let settings = $state.raw(remembered());

/** These belong to this device only. */
export const vaultSettings = (): VaultSettings => settings;

export function setVaultSettings(changed: Partial<VaultSettings>): void {
	settings = { ...settings, ...changed };
	try {
		localStorage.setItem(MEMORY, JSON.stringify(settings));
	} catch (error) {
		console.error(error);
	}
	if (changed.cover !== undefined) applyCover();
}

function applyCover(): void {
	nativeVaultStore
		.cover(settings.cover)
		.catch((error: unknown) => console.error(error));
}

/** Locks when the app is left. */
export function guardVault(): () => void {
	if (!extra("vault")) {
		// It would go on hiding the app in the app switcher.
		nativeVaultStore.cover(false).catch(console.error);
		vault.lock();
		return () => undefined;
	}
	applyCover();
	const watch = () => {
		if (document.visibilityState === "hidden" && settings.lockOnLeave)
			vault.lock({ finish: keepAliveOn() });
	};
	document.addEventListener("visibilitychange", watch);
	return () => document.removeEventListener("visibilitychange", watch);
}
