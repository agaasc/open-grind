import { isOriginal } from "#lib/extras/extras.svelte.ts";
import { listen } from "@tauri-apps/api/event";

import { untrack } from "svelte";

import { onSignOut } from "#lib/api/sign-out.ts";
import { PrivateHistoryState } from "./private-history-state.svelte";
import { nativePrivateHistoryStore } from "./store";

const MEMORY = "shown-at-start";

export const privateHistory = new PrivateHistoryState({
	store: nativePrivateHistoryStore,
	memory: {
		get on() {
			return localStorage.getItem(MEMORY) !== null;
		},
		// While it is off, nothing may tell that there is one.
		set on(on) {
			if (on) localStorage.setItem(MEMORY, "1");
			else localStorage.removeItem(MEMORY);
		},
	},
});

// The records stay: they belong to this device and not to the account.
onSignOut(async () => {
	await Promise.resolve();
	privateHistory.hide();
});

/**
 * Shows it at the start of the app, unless it was turned off, hides it on a
 * shake and asks again when the app comes back.
 */
export function guardPrivateHistory(): () => void {
	if (isOriginal()) return () => undefined;
	let started = false;
	const watch = () => {
		if (document.visibilityState === "hidden") privateHistory.leave();
		else if (started) void privateHistory.comeBack();
		else {
			// Face ID needs the screen, and the app can start without it.
			started = true;
			privateHistory
				.showAgain()
				.catch((error: unknown) => console.error(error));
		}
	};
	untrack(watch);
	document.addEventListener("visibilitychange", watch);
	const shaken = listen("private-history-shaken", () => {
		if (privateHistory.settings.shakeToHide) privateHistory.turnOff();
	});
	shaken.catch((error: unknown) => console.error(error));
	return () => {
		document.removeEventListener("visibilitychange", watch);
		void shaken.then((stop) => stop()).catch(() => undefined);
	};
}
