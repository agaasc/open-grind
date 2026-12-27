import { preferencesSnapshot } from "#lib/app-data/preferences.svelte.ts";
import { currentPlatform } from "#lib/platform/os.ts";

/** Only iOS stops an app that is not in front, and only there this helps. */
export function keepAliveOffered(): boolean {
	return currentPlatform() === "ios";
}

export function keepAliveOn(): boolean {
	return keepAliveOffered() && preferencesSnapshot().keepAlive !== "off";
}

/** Whether long work may go on now, in front or behind other apps. */
export function mayWork(): boolean {
	return document.visibilityState !== "hidden" || keepAliveOn();
}
