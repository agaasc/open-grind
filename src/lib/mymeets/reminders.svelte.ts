import { isMyMeets } from "./here";
import { neighbours } from "./neighbours";
import { together } from "./together.svelte";

let myMeetsHere = $state(false);

/** Looks again whenever the app is opened: MyMeets may be gone by then. */
export function watchForMyMeets(): () => void {
	if (isMyMeets) return () => undefined;
	const look = () => {
		if (document.visibilityState !== "visible") return;
		neighbours.isHere("mymeets").then(
			(here) => (myMeetsHere = here),
			(error: unknown) => console.error(error),
		);
	};
	look();
	document.addEventListener("visibilitychange", look);
	return () => document.removeEventListener("visibilitychange", look);
}

/** Only one of the two apps on a device sends the reminders. */
export function sendsReminders(): boolean {
	const { byMyMeets, at } = together().reminders;
	if (isMyMeets) return byMyMeets;
	return !(myMeetsHere && at > 0 && byMyMeets);
}
