import { listen } from "@tauri-apps/api/event";

import { onSignOut } from "#lib/api/sign-out.ts";
import { PrivateHistoryState } from "./private-history-state.svelte";
import { nativePrivateHistoryStore } from "./store";

export const privateHistory = new PrivateHistoryState({
	store: nativePrivateHistoryStore,
});

// The records stay: they belong to this device and not to the account.
onSignOut(async () => {
	await Promise.resolve();
	privateHistory.hide();
});

/** Hides on a shake and asks again when the app comes back. */
export function guardPrivateHistory(): () => void {
	const watch = () => {
		if (document.visibilityState === "hidden") privateHistory.leave();
		else void privateHistory.comeBack();
	};
	document.addEventListener("visibilitychange", watch);
	const shaken = listen("private-history-shaken", () => {
		if (privateHistory.settings.shakeToHide) privateHistory.hide();
	});
	shaken.catch((error: unknown) => console.error(error));
	return () => {
		document.removeEventListener("visibilitychange", watch);
		void shaken.then((stop) => stop()).catch(() => undefined);
	};
}
