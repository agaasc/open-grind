import { delay } from "#lib/util/delay.ts";
import { whenNotTyping } from "#lib/util/unhurried.ts";

export type Pace = {
	/** Between two requests. */
	gapMs: number;
	/** Added at random, so that requests don't tick like a clock. */
	jitterMs: number;
	/** After the user opened a chat or sent something. */
	holdMs: number;
	/** Between two pictures, on average. */
	briefMs: number;
};

export const GENTLE_PACE: Pace = {
	...{ gapMs: 1200, jitterMs: 800, holdMs: 5000, briefMs: 400 },
};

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

	/** Between two small pictures, which the inbox loads in bulk as well. */
	async brief(): Promise<void> {
		await this.#wait(this.#pace.briefMs * (0.5 + Math.random()));
		await whenNotTyping();
	}

	async next(): Promise<void> {
		await this.#wait(
			this.#pace.gapMs + Math.random() * this.#pace.jitterMs,
		);
		await whenNotTyping();
		for (;;) {
			const held = this.#heldUntil - this.#clock();
			if (held <= 0) return;
			await this.#wait(held);
		}
	}
}
