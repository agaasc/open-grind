import type { LockWhen } from "#lib/private-history/model.ts";
import type { PrivateHistoryState } from "#lib/private-history/private-history-state.svelte.ts";

const MINUTE = 60_000;
const MINUTES: Partial<Record<LockWhen, number>> = {
	min1: 1,
	min5: 5,
	min15: 15,
};
const minutesOf = (when: LockWhen): number | null => MINUTES[when] ?? null;

/**
 * The lock of the Meets tab. It is always locked at the start, whatever shows
 * on profiles and in Browse, and what it locks again after is his choice.
 */
export class MeetsLock {
	#unlocked = $state(false);
	/** Hidden and shown again, it is locked once more. */
	#openedAs = $state(0);
	/** Which part of him is somewhere else, and since when. */
	#leftAt: number | null = null;
	#timer: ReturnType<typeof setTimeout> | null = null;
	#asking: Promise<void> | null = null;
	readonly #history: PrivateHistoryState;
	readonly #now: () => number;

	constructor({
		history,
		now = Date.now,
	}: {
		history: PrivateHistoryState;
		now?: () => number;
	}) {
		this.#history = history;
		this.#now = now;
	}

	/** A shake, signing out or an error takes the records away as well. */
	get open(): boolean {
		return (
			this.#unlocked &&
			this.#history.loaded &&
			this.#history.opened === this.#openedAs
		);
	}

	get asking(): boolean {
		return this.#asking !== null;
	}

	/** One Face ID, however often it is tapped. */
	unlock(): Promise<void> {
		this.#asking ??= this.#ask().finally(() => (this.#asking = null));
		return this.#asking;
	}

	async #ask(): Promise<void> {
		if (this.open) return;
		await this.#history.check();
		if (this.#history.loaded) await this.#history.confirm();
		else await this.#history.show({ marks: false });
		this.#open();
	}

	/** By a tap on the tab, which must not begin a journal. */
	async unlockIfSetUp(): Promise<void> {
		await this.#history.check();
		if (this.#history.phase === "hidden" || this.#history.loaded)
			await this.unlock();
	}

	/** Face ID was just asked for something else that shows the journal. */
	alreadyAsked(): void {
		if (this.#history.loaded) this.#open();
	}

	#open(): void {
		this.#stopWaiting();
		this.#openedAs = this.#history.opened;
		this.#unlocked = true;
	}

	lock(): void {
		this.#stopWaiting();
		if (!this.#unlocked) return;
		this.#unlocked = false;
		// Without marks nothing else needs the records.
		if (this.#history.loaded && !this.#history.open) this.#history.hide();
	}

	leftTab(): void {
		if (!this.open) return;
		if (this.#history.settings.lockWhen === "tab") this.lock();
		else this.#wait();
	}

	leftApp(): void {
		if (!this.open) return;
		const { lockWhen } = this.#history.settings;
		if (lockWhen === "tab" || lockWhen === "app") this.lock();
		else this.#wait();
	}

	/** Timers stand still while the app is in the background. */
	cameBack({ toTab }: { toTab: boolean }): void {
		const minutes = minutesOf(this.#history.settings.lockWhen);
		if (
			this.#leftAt !== null &&
			minutes !== null &&
			this.#now() - this.#leftAt >= minutes * MINUTE
		)
			this.lock();
		else if (toTab) this.#stopWaiting();
	}

	#wait(): void {
		const minutes = minutesOf(this.#history.settings.lockWhen);
		if (minutes === null || this.#leftAt !== null) return;
		this.#leftAt = this.#now();
		this.#timer = setTimeout(() => this.lock(), minutes * MINUTE);
	}

	#stopWaiting(): void {
		if (this.#timer !== null) clearTimeout(this.#timer);
		this.#timer = null;
		this.#leftAt = null;
	}
}
