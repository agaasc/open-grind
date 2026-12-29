import { registerAccountCache } from "#lib/api/account-caches.ts";
import { albumFeed } from "#lib/albums/album-feed.svelte.ts";
import { extra } from "#lib/extras/extras.svelte.ts";
import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
import { MeetsLock } from "./lock.svelte.ts";

export const meetsLock = new MeetsLock({ history: privateHistory });

export const meetsParts = ["next", "met", "no"] as const;
export type MeetsPart = (typeof meetsParts)[number];

export const inboxPages = ["chats", "albums", "meets"] as const;
export type InboxPage = (typeof inboxPages)[number];

class MeetsTab {
	/** The inbox shows this page and not the chats. */
	shown = $state(false);
	part = $state<MeetsPart>("next");
	calendar = $state(false);
	/** Where each part was left, for the way back from a profile. */
	readonly scrollY: Record<MeetsPart, number> = { next: 0, met: 0, no: 0 };
}
export const meetsTab = new MeetsTab();

/** The three pages of the inbox. One that is switched off is not there. */
export const inbox = {
	get pages(): InboxPage[] {
		return inboxPages.filter(
			(page) =>
				page === "chats" ||
				extra(page === "albums" ? "albumsTab" : "meets"),
		);
	},
	get page(): InboxPage {
		if (meetsTab.shown && extra("meets")) return "meets";
		return albumFeed.shown && extra("albumsTab") ? "albums" : "chats";
	},
	set page(page) {
		meetsTab.shown = page === "meets";
		albumFeed.shown = page === "albums";
	},
};

registerAccountCache({
	reset: () => {
		meetsTab.shown = false;
		meetsLock.lock();
	},
});
