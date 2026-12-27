import { untrack } from "svelte";

import { preferencesSnapshot } from "#lib/app-data/preferences.svelte.ts";
import { currentPlatform } from "#lib/platform/os.ts";
import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
import { PrivateHistoryError } from "#lib/private-history/store.ts";
import { vault, vaultSettings } from "#lib/vault/vault.svelte.ts";
import { nativeArchive } from "./native";
import { adoptSettings, readStamped } from "./settings";

const AFTER_A_CHANGE_MS = 5000;
const WITHOUT_MEDIA = "archive-sync-without-media";

/** Keeps this device and the shared folder the same. */
class SyncState {
	folder = $state<string | null>(null);
	/** The name on the certificate, when iOS hands over no folder for it. */
	signedAs = $state<string | null>(null);
	/** The folder belongs to a code this device does not have yet. */
	needsCode = $state(false);
	running = $state(false);
	lastAt = $state<number | null>(null);
	failure = $state.raw<unknown>(null);
	media = $state(localStorage.getItem(WITHOUT_MEDIA) === null);
	#again = false;

	async load(): Promise<void> {
		const { folder, signedAs } = await nativeArchive.state();
		this.folder = folder;
		this.signedAs = signedAs;
	}

	setMedia(media: boolean): void {
		this.media = media;
		if (media) localStorage.removeItem(WITHOUT_MEDIA);
		else localStorage.setItem(WITHOUT_MEDIA, "1");
		void this.sync();
	}

	/** Answers whether a folder was chosen. */
	async choose(): Promise<boolean> {
		const chosen = await nativeArchive.chooseFolder();
		if (chosen === null) return false;
		this.folder = chosen.name;
		this.needsCode = chosen.needsCode;
		if (!chosen.needsCode) void this.sync();
		return true;
	}

	async join(code: string): Promise<void> {
		await nativeArchive.joinFolder(code);
		this.needsCode = false;
		await privateHistory.renew({ changed: true });
		await privateHistory.keepProtection();
		void this.sync();
	}

	async stop(): Promise<void> {
		await nativeArchive.forgetFolder();
		this.folder = null;
		this.needsCode = false;
		this.lastAt = null;
		this.failure = null;
	}

	/** Never fails: what went wrong is shown in the settings. */
	async sync(): Promise<void> {
		if (this.folder === null || this.needsCode) return;
		if (this.running) {
			this.#again = true;
			return;
		}
		this.running = true;
		try {
			do {
				this.#again = false;
				await this.#exchange();
			} while (this.#again);
			this.lastAt = Date.now();
			this.failure = null;
		} catch (error) {
			console.error(error);
			if (error instanceof PrivateHistoryError) {
				if (error.kind === "otherKey") this.needsCode = true;
				// Hidden while it ran, which is no failure.
				if (error.kind === "locked") return;
			}
			this.failure = error;
		} finally {
			this.running = false;
		}
	}

	async #exchange(): Promise<void> {
		const theirs = await nativeArchive.folderSettings();
		const merged = JSON.stringify(await adoptSettings(readStamped(theirs)));
		if (merged !== theirs) await nativeArchive.saveFolderSettings(merged);
		if (privateHistory.open) {
			const changed = await nativeArchive.syncFolder(this.media);
			if (changed) await privateHistory.renew({ changed });
		}
		if (vault.open && vaultSettings().sync && vault.progress === null) {
			if (await nativeArchive.syncVault()) await vault.renew();
		}
	}
}

export const sharedFolder = new SyncState();

/** Syncs at the start, on the way back, and shortly after each change. */
export function keepInSync(): () => void {
	if (__DEMO__ || currentPlatform() !== "ios") return () => undefined;
	sharedFolder
		.load()
		.then(() => sharedFolder.sync())
		.catch((error: unknown) => console.error(error));
	const watch = () => {
		if (document.visibilityState === "visible") void sharedFolder.sync();
	};
	document.addEventListener("visibilitychange", watch);
	const stop = $effect.root(() => {
		$effect(() => {
			void [privateHistory.open, privateHistory.changes];
			void [vault.open, vault.changes, vaultSettings().sync];
			void preferencesSnapshot();
			const timer = setTimeout(
				() => untrack(() => void sharedFolder.sync()),
				AFTER_A_CHANGE_MS,
			);
			return () => clearTimeout(timer);
		});
	});
	return () => {
		document.removeEventListener("visibilitychange", watch);
		stop();
	};
}
