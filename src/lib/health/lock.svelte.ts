import type { HealthSettings } from "./model";

const MINUTE = 60_000;
const MINUTES: Partial<Record<HealthSettings["lockWhen"], number>> = {
	min1: 1,
	min5: 5,
	min15: 15,
};

/** The lock of the Health tab, apart from the one of the meets. */
export class HealthLock {
	open = $state(false);
	asking = $state(false);
	#asked: Promise<void> | null = null;
	#leftAt: number | null = null;
	#timer: ReturnType<typeof setTimeout> | null = null;
	readonly #when: () => HealthSettings["lockWhen"];
	readonly #confirm: () => Promise<void>;
	readonly #now: () => number;

	constructor({
		when,
		confirm,
		now = Date.now,
	}: {
		when: () => HealthSettings["lockWhen"];
		confirm: () => Promise<void>;
		now?: () => number;
	}) {
		this.#when = when;
		this.#confirm = confirm;
		this.#now = now;
	}

	/** Asks once, however often it is tapped. */
	unlock(): Promise<void> {
		if (this.open) return Promise.resolve();
		this.#asked ??= this.#ask().finally(() => {
			this.#asked = null;
			this.asking = false;
		});
		return this.#asked;
	}

	async #ask(): Promise<void> {
		this.asking = true;
		await this.#confirm();
		this.#stopWaiting();
		this.open = true;
	}

	lock(): void {
		this.#stopWaiting();
		this.open = false;
	}

	leftTab(): void {
		if (!this.open) return;
		if (this.#when() === "tab") this.lock();
		else this.#wait();
	}

	leftApp(): void {
		if (!this.open) return;
		if (this.#when() === "tab" || this.#when() === "app") this.lock();
		else this.#wait();
	}

	/** Timers stand still while the app is in the background. */
	cameBack({ toTab }: { toTab: boolean }): void {
		const minutes = MINUTES[this.#when()];
		if (
			this.#leftAt !== null &&
			minutes !== undefined &&
			this.#now() - this.#leftAt >= minutes * MINUTE
		)
			this.lock();
		else if (toTab) this.#stopWaiting();
	}

	#wait(): void {
		const minutes = MINUTES[this.#when()];
		if (minutes === undefined || this.#leftAt !== null) return;
		this.#leftAt = this.#now();
		this.#timer = setTimeout(() => this.lock(), minutes * MINUTE);
	}

	#stopWaiting(): void {
		if (this.#timer !== null) clearTimeout(this.#timer);
		this.#timer = null;
		this.#leftAt = null;
	}
}
