import { delay } from "#lib/util/delay.ts";

export type Pace = {
	/** Between two requests. */
	gapMs: number;
	/** Added at random, so that requests don't tick like a clock. */
	jitterMs: number;
	/** After the user opened a chat or sent something. */
	holdMs: number;
};

export const GENTLE_PACE: Pace = { gapMs: 1200, jitterMs: 800, holdMs: 5000 };

export class Pacer {
	#pace: Pace;
	#clock: () => number;
	#wait: (ms: number) => Promise<void>;
	#heldUntil = 0;

	constructor({
		pace = GENTLE_PACE,
		clock = Date.now,
		wait = delay,
	}: {
		pace?: Pace;
		clock?: () => number;
		wait?: (ms: number) => Promise<void>;
	} = {}) {
		this.#pace = pace;
		this.#clock = clock;
		this.#wait = wait;
	}

	hold(): void {
		this.#heldUntil = this.#clock() + this.#pace.holdMs;
	}

	async next(): Promise<void> {
		await this.#wait(
			this.#pace.gapMs + Math.random() * this.#pace.jitterMs,
		);
		for (;;) {
			const held = this.#heldUntil - this.#clock();
			if (held <= 0) return;
			await this.#wait(held);
		}
	}
}
