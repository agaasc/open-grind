import { invoke } from "@tauri-apps/api/core";

import { healthLock } from "#lib/health/health.svelte.ts";
import { meetsLock } from "#lib/meets/meets.svelte.ts";
import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
import { vault } from "#lib/vault/vault.svelte.ts";

const MEMORY = "lock-again";
const MINUTE = 60_000;

/** After how many minutes away, null for only by hand or at the next start. */
export const lockAfter = [0, 1, 5, 15, null] as const;
export type LockAfter = (typeof lockAfter)[number];

function remembered(): LockAfter {
	const stored = localStorage.getItem(MEMORY);
	return lockAfter.find((one) => String(one) === stored) ?? 0;
}

/** One lock for the whole app. Face ID is asked for once and opens it all. */
class AppLock {
	open = $state(false);
	after = $state<LockAfter>(remembered());
	#asking: Promise<void> | null = null;
	#leftAt: number | null = null;

	unlock(): Promise<void> {
		this.#asking ??= this.#ask().finally(() => (this.#asking = null));
		return this.#asking;
	}

	async #ask(): Promise<void> {
		if (this.open) return;
		await meetsLock.unlock();
		await this.opened();
	}

	/** The native part lets the others through once one of them was asked. */
	async opened(): Promise<void> {
		meetsLock.alreadyAsked();
		await healthLock.unlock();
		// Without it the rest still works.
		await vault.unlock().catch((error: unknown) => console.error(error));
		this.#leftAt = null;
		this.open = true;
	}

	lock(): void {
		if (!this.open) return;
		this.open = false;
		meetsLock.lock();
		healthLock.lock();
		vault.lock();
		privateHistory.hide();
		if (!__DEMO__)
			invoke("app_gate_close").catch((error: unknown) =>
				console.error(error),
			);
	}

	setAfter(after: LockAfter): void {
		this.after = after;
		localStorage.setItem(MEMORY, String(after));
	}

	left(): void {
		if (!this.open) return;
		if (this.after === 0) this.lock();
		else this.#leftAt = Date.now();
	}

	/** Timers stand still while the app is in the background. */
	cameBack(): void {
		if (
			this.#leftAt !== null &&
			this.after !== null &&
			Date.now() - this.#leftAt >= this.after * MINUTE
		)
			this.lock();
		this.#leftAt = null;
	}
}

export const appLock = new AppLock();
