import { page } from "$app/state";
import { untrack } from "svelte";

import { extra } from "#lib/extras/extras.svelte.ts";
import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
import { inbox, meetsLock } from "./meets.svelte.ts";

/** These pages are opened from the tab, so on them he is still in it. */
const OF_THE_TAB = ["/settings/history", "/settings/app/private"];

export function inMeets(path: string): boolean {
	return (
		OF_THE_TAB.some((start) => path.startsWith(start)) ||
		(path.startsWith("/chat") && inbox.page === "meets")
	);
}

/** Tells the lock when he goes away and when he is back. */
export function guardMeets(): () => void {
	if (!extra("meets")) return () => undefined;
	let covered = false;
	const watch = () => {
		if (document.visibilityState === "hidden") {
			covered = meetsLock.open && privateHistory.covered;
			meetsLock.leftApp();
			return;
		}
		const here = inMeets(page.url.pathname);
		meetsLock.cameBack({ toTab: here });
		if (!covered || !here) return;
		covered = false;
		// The app itself asked who came back, and once is enough.
		void privateHistory.comeBack().then(() => {
			if (!privateHistory.covered) meetsLock.alreadyAsked();
		});
	};
	document.addEventListener("visibilitychange", watch);
	const stop = $effect.root(() => {
		const here = $derived(inMeets(page.url.pathname));
		$effect(() => {
			if (here) untrack(() => meetsLock.cameBack({ toTab: true }));
			else untrack(() => meetsLock.leftTab());
		});
	});
	return () => {
		stop();
		document.removeEventListener("visibilitychange", watch);
	};
}
