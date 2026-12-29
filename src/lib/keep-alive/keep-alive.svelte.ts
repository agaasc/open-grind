import { extra } from "#lib/extras/extras.svelte.ts";
import { invoke } from "@tauri-apps/api/core";
import { SvelteMap } from "svelte/reactivity";

import { appLifecycle } from "#lib/api/app-lifecycle.svelte.ts";
import { preferencesSnapshot } from "#lib/app-data/preferences.svelte.ts";
import { sharedFolder } from "#lib/archive/sync.svelte.ts";
import { chatCache } from "#lib/chat-cache/chat-cache.svelte.ts";
import { favoritesTransfer } from "#lib/favorites-transfer/favorites-transfer.svelte.ts";
import type { PlainMessageKey } from "#lib/i18n/index.ts";
import { vault } from "#lib/vault/vault.svelte.ts";
import { localNoticesOn } from "#lib/push/local-notices.ts";
import { keepAliveOffered } from "./allowed";

export type RunningWork = {
	name: PlainMessageKey;
	/** Null while it is not known how much there is. */
	progress: { done: number; total: number } | null;
};

let next = 0;
const named = new SvelteMap<number, PlainMessageKey>();

/** Counts as work until it is over, such as restoring a backup. */
export async function whileWorking<T>(
	name: PlainMessageKey,
	work: () => Promise<T>,
): Promise<T> {
	const id = next++;
	named.set(id, name);
	try {
		return await work();
	} finally {
		named.delete(id);
	}
}

function cachingChats(): RunningWork | null {
	const cache = chatCache();
	if (cache === null) return null;
	switch (cache.phase) {
		case "opening":
		case "finding":
			return { name: "added.chatCache.title", progress: null };
		case "caching":
		case "waiting":
			return {
				name: "added.chatCache.title",
				progress: { done: cache.cached, total: cache.found },
			};
		case "profiles":
			return {
				name: "added.chatCache.title",
				progress: { done: cache.profiles, total: cache.found },
			};
		default:
			return null;
	}
}

function movingFavorites(): RunningWork | null {
	const { transfer, left, dayFull } = favoritesTransfer;
	const total = transfer.list?.people.length ?? 0;
	if (
		transfer.into === null ||
		transfer.stopped !== null ||
		left === 0 ||
		dayFull
	)
		return null;
	return {
		name: "added.favorites.title",
		progress: { done: total - left, total },
	};
}

/** Everything that takes long and is going on now. */
export function runningWork(): RunningWork[] {
	return [
		cachingChats(),
		movingFavorites(),
		sharedFolder.running
			? {
					name: "added.archive.sync.title" as const,
					progress: null,
				}
			: null,
		vault.progress === null
			? null
			: { name: "added.vault.title" as const, progress: vault.progress },
		...[...named.values()].map((name) => ({ name, progress: null })),
	].filter((work) => work !== null);
}

/** Tells iOS to let the app go on, exactly for as long as it is wanted. */
export function keepAppAlive(): () => void {
	if (__DEMO__ || !keepAliveOffered()) return () => undefined;
	const stop = $effect.root(() => {
		const wanted = $derived.by(() => {
			if (!extra("background")) return false;
			// A message can come at any time.
			if (localNoticesOn()) return true;
			switch (preferencesSnapshot().keepAlive) {
				case "off":
					return false;
				case "always":
					return true;
				case "work":
					return runningWork().length > 0;
			}
		});
		$effect(() => {
			invoke("keep_alive", { active: wanted }).catch((error: unknown) =>
				console.error("[keep-alive] could not change it", error),
			);
		});
	});
	appLifecycle.staysConnected = () => extra("background") && localNoticesOn();
	return () => {
		appLifecycle.staysConnected = () => false;
		stop();
	};
}
