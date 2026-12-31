import { photoLook } from "#lib/vault/look.svelte.ts";
import { extra } from "#lib/extras/extras.svelte.ts";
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

/** So often it tries again, as long as it could not be opened. */
const AGAIN_EVERY_MS = 2_000;

/**
 * Shows it unless it was turned off, hides it on a shake and asks again when
 * the app comes back. The app can start without the screen, or while the phone
 * is locked, so one try at the start is not enough.
 */
export function guardPrivateHistory({
	onShake,
}: {
	/** Where a shake does not hide the marks, it may still lock something. */
	onShake?: () => void;
} = {}): () => void {
	if (!extra("meets")) return () => undefined;
	const again = () => {
		if (document.visibilityState !== "visible") return;
		privateHistory
			.showAgain()
			.catch((error: unknown) => console.error(error));
	};
	const watch = () => {
		if (document.visibilityState === "hidden") privateHistory.leave();
		else {
			privateHistory.mayAskAgain();
			if (privateHistory.open) void privateHistory.comeBack();
			else again();
		}
	};
	untrack(watch);
	document.addEventListener("visibilitychange", watch);
	const trying = setInterval(again, AGAIN_EVERY_MS);
	const shaken = listen("private-history-shaken", () => {
		photoLook.blur();
		if (privateHistory.settings.shakeToHide) privateHistory.turnOff();
		else if (privateHistory.settings.lockWhen === "shake") onShake?.();
	});
	shaken.catch((error: unknown) => console.error(error));
	return () => {
		clearInterval(trying);
		document.removeEventListener("visibilitychange", watch);
		void shaken.then((stop) => stop()).catch(() => undefined);
	};
}
