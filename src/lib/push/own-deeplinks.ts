/** A tap on a notification of the app itself, or a link of MyMeets. */
type Opening = (values: URLSearchParams) => void;

const openings = new Map<string, Opening>();
/** The tap may have started the app, before the page was there to open. */
let waiting: string | null = null;

export const PLANS_DEEPLINK = "opengrind://plans";

/** The whole link, or else what stands before its values. */
function openingOf(deeplink: string): [string, Opening] | null {
	const [path = ""] = deeplink.split("?", 1);
	for (const start of [deeplink, path]) {
		const open = openings.get(start);
		if (open) return [start, open];
	}
	return null;
}

const valuesOf = (deeplink: string): URLSearchParams =>
	new URLSearchParams(deeplink.split("?")[1] ?? "");

/** For the link with its values, or for any values without them. */
export function opensOwnDeeplink(deeplink: string, open: Opening): () => void {
	openings.set(deeplink, open);
	if (waiting !== null && openingOf(waiting)?.[0] === deeplink) {
		const values = valuesOf(waiting);
		waiting = null;
		open(values);
	}
	return () => {
		if (openings.get(deeplink) === open) openings.delete(deeplink);
	};
}

/** Whether it was one of ours. */
export function followOwnDeeplink(deeplink: string): boolean {
	if (!deeplink.startsWith("opengrind://")) return false;
	const found = openingOf(deeplink);
	if (found) found[1](valuesOf(deeplink));
	else waiting = deeplink;
	return true;
}
