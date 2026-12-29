import { goto } from "$app/navigation";
import { page } from "$app/state";
import { untrack } from "svelte";

import { extra } from "#lib/extras/extras.svelte.ts";
import { inbox } from "#lib/meets/meets.svelte.ts";
import { opensOwnDeeplink } from "#lib/push/own-deeplinks.ts";
import { healthLock, healthTab } from "./health.svelte";
import {
	followMeets,
	keepHealthReminders,
	readHealthAnswers,
} from "./reminders.svelte";

/** Known to `src-tauri/src/health/ios.rs`. */
export const HEALTH_DEEPLINK = "opengrind://health";
/** One of the buttons was tapped, and only "Later today" needs the app. */
const ANSWERED = `${HEALTH_DEEPLINK}?answer`;

const isHere = (path: string): boolean =>
	path.startsWith("/settings/health") ||
	(path.startsWith("/chat") && inbox.page === "health");

function openHealth(): void {
	inbox.page = "health";
	healthTab.part = "today";
	void goto("/chat");
	void healthLock.unlock().catch(() => undefined);
}

/** The lock, the reminders and what the meets have to say. */
export function guardHealth(): () => void {
	if (!extra("health")) return () => undefined;
	const watch = () => {
		if (document.visibilityState === "hidden") healthLock.leftApp();
		else healthLock.cameBack({ toTab: isHere(page.url.pathname) });
	};
	const answered = () =>
		void readHealthAnswers()
			.then(() => {
				if (healthTab.moving !== null) openHealth();
			})
			.catch((error: unknown) => console.error(error));
	document.addEventListener("visibilitychange", watch);
	const stops = [
		opensOwnDeeplink(HEALTH_DEEPLINK, openHealth),
		opensOwnDeeplink(ANSWERED, answered),
		followMeets(),
		keepHealthReminders(),
		$effect.root(() => {
			const here = $derived(isHere(page.url.pathname));
			$effect(() => {
				if (here) untrack(() => healthLock.cameBack({ toTab: true }));
				else untrack(() => healthLock.leftTab());
			});
		}),
	];
	return () => {
		for (const stop of stops) stop();
		document.removeEventListener("visibilitychange", watch);
	};
}
