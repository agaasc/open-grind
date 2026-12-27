import { extra } from "#lib/extras/extras.svelte.ts";
import type { TextsChoice } from "./texts-filter";

/** Until the app is opened again, like the other filters of the grid. */
const chosen = $state<{
	grid: TextsChoice | null;
	inbox: TextsChoice | null;
}>({ grid: null, inbox: null });

export const textsFilter = {
	get grid(): TextsChoice | null {
		return extra("replies") ? chosen.grid : null;
	},
	set grid(choice) {
		chosen.grid = choice;
	},
	get inbox(): TextsChoice | null {
		return extra("replies") ? chosen.inbox : null;
	},
	set inbox(choice) {
		chosen.inbox = choice;
	},
};
