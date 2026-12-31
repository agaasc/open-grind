import { toast } from "svelte-sonner";

import { call, PrivateHistoryError } from "#lib/private-history/store.ts";
import { describeVaultError } from "./describe";

/**
 * Whether kept photos show clearly. They are blurred until Face ID or the
 * passcode says so, even in an open vault, and again once the app is left.
 */
export class PhotoLook {
	clear = $state(false);
	#asking: Promise<boolean> | null = null;
	readonly #confirm: () => Promise<unknown>;

	constructor(confirm: () => Promise<unknown>) {
		this.#confirm = confirm;
	}

	/** Answers whether they show now. */
	show(): Promise<boolean> {
		this.#asking ??= this.#ask().finally(() => (this.#asking = null));
		return this.#asking;
	}

	async #ask(): Promise<boolean> {
		if (this.clear) return true;
		try {
			await this.#confirm();
		} catch (error) {
			if (
				!(error instanceof PrivateHistoryError) ||
				error.kind !== "cancelled"
			) {
				console.error(error);
				toast.error(describeVaultError(error));
			}
			return false;
		}
		// Left while it was asked.
		if (document.visibilityState === "hidden") return false;
		this.clear = true;
		document.addEventListener("visibilitychange", this.#left);
		return true;
	}

	blur(): void {
		this.clear = false;
		document.removeEventListener("visibilitychange", this.#left);
	}

	readonly #left = () => {
		if (document.visibilityState === "hidden") this.blur();
	};

	/** What opens a photo asks first. */
	whenClear(open: () => void): void {
		if (this.clear) open();
		else
			void this.show().then((clear) => {
				if (clear) open();
			});
	}
}

export const photoLook = new PhotoLook(() => call("photo_vault_look"));

/**
 * For the picture itself, in something that cuts off what is around it. A large
 * one needs more of it, or it can still be made out.
 */
export const lookClass = (size: "small" | "large" = "small"): string =>
	photoLook.clear
		? ""
		: size === "small"
			? "scale-150 blur-2xl"
			: "scale-150 blur-[5rem]";
