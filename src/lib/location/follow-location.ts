import { showErrorToast } from "#lib/api/error-toast.ts";
import { preferencesSnapshot } from "#lib/app-data/preferences.svelte.ts";
import { gridState } from "#lib/grid/grid-state.svelte.ts";
import { t } from "#lib/i18n/index.ts";
import { isMobilePlatform } from "#lib/platform/os.ts";
import { autoLocation, hasMoved } from "./auto-location";
import { locationRequest } from "./location-request.svelte";

export const FOLLOW_EVERY_MS = 60_000;
export const FOLLOW_AGAIN_MS = 5_000;
/** Then it is no longer just a slow start of the GPS. */
export const FAILURES_TO_REPORT = 4;

/**
 * Keeps an automatic location up to date while the app is in front.
 *
 * The grid asks for the location too, but only when it loads, and it gives up
 * after a while so that it is not kept waiting. A fix that takes longer was
 * lost there. This waits for it, tries again, and then moves the grid.
 */
export class LocationFollower {
	#timer: ReturnType<typeof setTimeout> | undefined;
	#failures = 0;
	#reported = false;
	#running = false;

	start(): () => void {
		if (!isMobilePlatform()) return () => undefined;
		const onVisible = () => {
			clearTimeout(this.#timer);
			if (!document.hidden) this.#plan(FOLLOW_AGAIN_MS);
		};
		this.#running = true;
		document.addEventListener("visibilitychange", onVisible);
		this.#plan(FOLLOW_AGAIN_MS);
		return () => {
			this.#running = false;
			clearTimeout(this.#timer);
			document.removeEventListener("visibilitychange", onVisible);
		};
	}

	#plan(ms: number): void {
		clearTimeout(this.#timer);
		this.#timer = setTimeout(() => void this.#step(), ms);
	}

	async #step(): Promise<void> {
		const failed = await this.check().catch((error: unknown) => {
			console.error(error);
			return true;
		});
		if (this.#running && !document.hidden)
			this.#plan(failed ? FOLLOW_AGAIN_MS : FOLLOW_EVERY_MS);
	}

	/** Answers whether it should be tried again soon. */
	async check(): Promise<boolean> {
		const { autoUpdateLocation, geohash } = preferencesSnapshot();
		if (!autoUpdateLocation || !geohash || document.hidden) return false;
		if (autoLocation.suspended || locationRequest.pending) return true;
		const outcome = await locationRequest.run({ prompt: false });
		switch (outcome.status) {
			case "ok":
				this.#failures = 0;
				this.#reported = false;
				// The grid takes this fix from there and moves.
				if (hasMoved({ from: geohash, to: outcome.coords }))
					await gridState.refreshOrDefer({ attended: false });
				return false;
			case "error":
				this.#failures += 1;
				this.#report(outcome.error);
				return this.#failures < FAILURES_TO_REPORT;
			case "aborted":
				return true;
			case "denied":
			case "unsupported":
				// The grid explains it and turns the setting off.
				return false;
		}
	}

	#report(error: unknown): void {
		if (this.#reported || this.#failures < FAILURES_TO_REPORT) return;
		this.#reported = true;
		showErrorToast({
			label: t("browse.location.errors.autoUpdateFailed"),
			error,
		});
	}
}

export const locationFollower = new LocationFollower();
