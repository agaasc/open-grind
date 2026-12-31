import { registerAccountCache } from "#lib/api/account-caches.ts";
import { albumFeed } from "#lib/albums/album-feed.svelte.ts";
import { extra } from "#lib/extras/extras.svelte.ts";
import { healthLock, healthTab } from "#lib/health/health.svelte.ts";
import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
import { MeetsLock } from "./lock.svelte.ts";

export const meetsLock = new MeetsLock({ history: privateHistory });

export const meetsParts = ["next", "met", "no"] as const;
export type MeetsPart = (typeof meetsParts)[number];

export const inboxPages = ["chats", "albums", "meets", "health"] as const;
export type InboxPage = (typeof inboxPages)[number];

class MeetsTab {
	/** The inbox shows this page and not the chats. */
	shown = $state(false);
	part = $state<MeetsPart>("next");
	calendar = $state(false);
	/** MyMeets has a button for it at the top. */
	searching = $state(false);
	/** Where each part was left, for the way back from a profile. */
	readonly scrollY: Record<MeetsPart, number> = { next: 0, met: 0, no: 0 };
}
export const meetsTab = new MeetsTab();

/** The four pages of the inbox. One that is switched off is not there. */
export const inbox = {
	get pages(): InboxPage[] {
		return inboxPages.filter(
			(page) =>
				page === "chats" ||
				extra(page === "albums" ? "albumsTab" : page),
		);
	},
	get page(): InboxPage {
		if (healthTab.shown && extra("health")) return "health";
		if (meetsTab.shown && extra("meets")) return "meets";
		return albumFeed.shown && extra("albumsTab") ? "albums" : "chats";
	},
	set page(page) {
		healthTab.shown = page === "health";
		meetsTab.shown = page === "meets";
		albumFeed.shown = page === "albums";
	},
};

registerAccountCache({
	reset: () => {
		meetsTab.shown = false;
		meetsLock.lock();
		healthTab.shown = false;
		healthLock.lock();
	},
});
