import { registerAccountCache } from "#lib/api/account-caches.ts";

export const searchTabs = ["chats", "messages", "profiles"] as const;

export type SearchTab = (typeof searchTabs)[number];

export type SearchOrigin = "inbox" | "browse";

class SearchState {
	open = $state(false);
	origin: SearchOrigin = $state("inbox");
	tab: SearchTab = $state("chats");
	query = $state("");
	scrollTop = 0;

	show(origin: SearchOrigin): void {
		this.origin = origin;
		this.tab = origin === "browse" ? "profiles" : "chats";
		this.query = "";
		this.scrollTop = 0;
		this.open = true;
	}

	hide(): void {
		this.open = false;
		this.query = "";
		this.scrollTop = 0;
	}
}

export const searchState = new SearchState();
registerAccountCache({ reset: () => searchState.hide() });
