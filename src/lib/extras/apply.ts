import { invoke } from "@tauri-apps/api/core";

import { currentPlatform } from "#lib/platform/os.ts";
import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
import { vault } from "#lib/vault/vault.svelte.ts";
import { extra } from "./extras.svelte";

/** For what is running to stop before the page is gone. */
const LET_STOP_MS = 300;

/** Known to the native part as well, which decides it at its next start. */
export function applyFastMode(): void {
	if (__DEMO__ || currentPlatform() !== "ios") return;
	invoke("push_any_signature", { on: extra("fastMode") }).catch(
		(error: unknown) => console.error(error),
	);
}

/** The whole page anew, so that nothing of before is left in it. */
export async function startOver(): Promise<void> {
	applyFastMode();
	privateHistory.hide();
	vault.lock();
	await new Promise((resolve) => setTimeout(resolve, LET_STOP_MS));
	location.replace("/");
}
