import { extra } from "#lib/extras/extras.svelte.ts";
import { registerAccountCache } from "#lib/api/account-caches.ts";
import type { Period } from "./period";

export const searchTabs = ["chats", "messages", "profiles"] as const;

export type SearchTab = (typeof searchTabs)[number];

export type SearchOrigin = "inbox" | "browse";

class SearchState {
	#open = $state(false);
	origin: SearchOrigin = $state("inbox");
	tab: SearchTab = $state("chats");
	query = $state("");
	period: Period | null = $state.raw(null);
	/** Opens the choice of a date with the panel. */
	askDate = false;
	scrollTop = 0;

	get open(): boolean {
		return this.#open && extra("search");
	}
	set open(open) {
		this.#open = open;
	}

	/** From the date filter of the inbox. */
	showByDate(): void {
		this.show("inbox");
		this.askDate = true;
	}

	show(origin: SearchOrigin): void {
		this.origin = origin;
		this.tab = origin === "browse" ? "profiles" : "chats";
		this.query = "";
		this.period = null;
		this.askDate = false;
		this.scrollTop = 0;
		this.open = true;
	}

	hide(): void {
		this.open = false;
		this.query = "";
		this.period = null;
		this.scrollTop = 0;
	}
}

export const searchState = new SearchState();
registerAccountCache({ reset: () => searchState.hide() });
