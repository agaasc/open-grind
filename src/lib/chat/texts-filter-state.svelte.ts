import type { TextsChoice } from "./texts-filter";

/** Until the app is opened again, like the other filters of the grid. */
export const textsFilter = $state<{
	grid: TextsChoice | null;
	inbox: TextsChoice | null;
}>({ grid: null, inbox: null });
