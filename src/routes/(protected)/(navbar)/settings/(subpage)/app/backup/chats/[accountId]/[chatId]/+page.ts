import type { PageLoad } from "./$types";

/** The message to open at, set by a search result. */
export const load: PageLoad = ({ url }) => ({
	message: url.searchParams.get("message"),
});
