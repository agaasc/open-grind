import { MediaQuery } from "svelte/reactivity";

/** An iPad on its side. Upright even the largest one is narrower. */
export const wide = new MediaQuery("(min-width: 1050px)");
