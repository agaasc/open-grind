import { untrack } from "svelte";

import { preferencesSnapshot } from "#lib/app-data/preferences.svelte.ts";
import { currentPlatform } from "#lib/platform/os.ts";
import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
import { PrivateHistoryError } from "#lib/private-history/store.ts";
import { vault, vaultSettings } from "#lib/vault/vault.svelte.ts";
import { nativeArchive } from "./native";
import { isMyMeets } from "#lib/mymeets/here.ts";
import { usesMyMeets } from "#lib/mymeets/together.svelte.ts";
import { exchangePeople, forgetPeople } from "#lib/people/share.svelte.ts";
import { whenNotTyping } from "#lib/util/unhurried.ts";
import { adoptSettings, readStamped, settingsMark } from "./settings";
import {
	isDue,
	readPeriod,
	type SyncPart,
	type SyncPeriod,
	type SyncTimes,
} from "./sync-period";

const AFTER_A_CHANGE_MS = 5000;
const LOOK_EVERY_MS = 60 * 1000;
const WITHOUT_MEDIA = "archive-sync-without-media";
const PERIOD = "archive-sync-period";
const DONE = "archive-sync-done";

function readTimes(): SyncTimes {
	try {
		const times: unknown = JSON.parse(localStorage.getItem(DONE) ?? "{}");
		return Object.fromEntries(
			Object.entries(times ?? {}).filter(
				([, at]) => typeof at === "number",
			),
		);
	} catch {
		return {};
	}
}

/** MyMeets has nothing but what lies in the folder. */
const syncsVault = (): boolean =>
	isMyMeets || usesMyMeets() || vaultSettings().sync;

/** Keeps this device and the shared folder the same. */
class SyncState {
	folder = $state<string | null>(null);
	/** The name on the certificate, when iOS hands over no folder for it. */
	signedAs = $state<string | null>(null);
	/** The folder belongs to a code this device does not have yet. */
	needsCode = $state(false);
	running = $state(false);
	#done = $state.raw<SyncTimes>(readTimes());
	readonly lastAt = $derived(this.#done.settings ?? null);
	/** Of this device alone. */
	period = $state<SyncPeriod>(
		isMyMeets ? 0 : readPeriod(localStorage.getItem(PERIOD)),
	);
	#triedAt = 0;
	failure = $state.raw<unknown>(null);
	media = $state(localStorage.getItem(WITHOUT_MEDIA) === null);
	#again = false;
	#settled: { theirs: string; own: string } | null = null;

	async load(): Promise<void> {
		const { folder, signedAs } = await nativeArchive.state();
		this.folder = folder;
		this.signedAs = signedAs;
	}

	setPeriod(period: SyncPeriod): void {
		this.period = period;
		localStorage.setItem(PERIOD, String(period));
		void this.syncWhenDue();
	}

	#note(...parts: SyncPart[]): void {
		const now = Date.now();
		this.#done = {
			...this.#done,
			...Object.fromEntries(parts.map((part) => [part, now])),
		};
		localStorage.setItem(DONE, JSON.stringify(this.#done));
	}

	#forgetTimes(): void {
		forgetPeople();
		this.#settled = null;
		this.#done = {};
		this.#triedAt = 0;
		localStorage.removeItem(DONE);
	}

	async syncWhenDue(): Promise<void> {
		const { period } = this;
		const parts: SyncPart[] = ["settings"];
		if (privateHistory.loaded) parts.push("journal");
		if (vault.open && syncsVault()) parts.push("vault");
		const [done, triedAt] = [this.#done, this.#triedAt];
		if (isDue({ period, parts, done, triedAt, now: Date.now() }))
			await this.sync();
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
		this.#forgetTimes();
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
		this.#forgetTimes();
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
				await whenNotTyping();
				await this.#exchange();
			} while (this.#again);
			this.failure = null;
			this.#triedAt = 0;
		} catch (error) {
			console.error(error);
			if (error instanceof PrivateHistoryError) {
				if (error.kind === "otherKey") this.needsCode = true;
				// Hidden while it ran, which is no failure.
				if (error.kind === "locked") return;
			}
			this.failure = error;
			this.#triedAt = Date.now();
		} finally {
			this.running = false;
		}
	}

	async #exchange(): Promise<void> {
		const theirs = await nativeArchive.folderSettings();
		// With the same on both sides since last time there is nothing to do.
		if (
			theirs !== this.#settled?.theirs ||
			settingsMark() !== this.#settled.own
		) {
			const merged = JSON.stringify(
				await adoptSettings(readStamped(theirs)),
			);
			if (merged !== theirs)
				await nativeArchive.saveFolderSettings(merged);
			this.#settled = { theirs: merged, own: settingsMark() };
		}
		this.#note("settings");
		// Both apps show the same only when neither waits.
		if (usesMyMeets() && localStorage.getItem(PERIOD) === null)
			this.period = 0;
		await exchangePeople();
		if (privateHistory.loaded) {
			const changed = await nativeArchive.syncFolder(this.media);
			if (changed) await privateHistory.renew({ changed });
			this.#note("journal");
		}
		if (vault.open && syncsVault() && vault.progress === null) {
			if (await nativeArchive.syncVault()) await vault.renew();
			this.#note("vault");
		}
	}
}

export const sharedFolder = new SyncState();

/** Syncs as often as was chosen, while the app is open. */
export function keepInSync(): () => void {
	if (__DEMO__ || currentPlatform() !== "ios") return () => undefined;
	sharedFolder
		.load()
		.then(() => sharedFolder.syncWhenDue())
		.catch((error: unknown) => console.error(error));
	const watch = () => {
		if (document.visibilityState === "visible")
			void sharedFolder.syncWhenDue();
	};
	document.addEventListener("visibilitychange", watch);
	const look = setInterval(() => {
		// After each change is no reason to look in between.
		if (sharedFolder.period !== 0) void sharedFolder.syncWhenDue();
	}, LOOK_EVERY_MS);
	const stop = $effect.root(() => {
		$effect(() => {
			// Just opened, and maybe not for long.
			if (privateHistory.loaded || vault.open)
				untrack(() => void sharedFolder.syncWhenDue());
		});
		$effect(() => {
			if (sharedFolder.period !== 0) return;
			void [privateHistory.loaded, privateHistory.changes];
			void [vault.open, vault.changes, syncsVault()];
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
		clearInterval(look);
		stop();
	};
}
