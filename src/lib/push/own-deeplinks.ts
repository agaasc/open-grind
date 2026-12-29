/** A tap on a notification of the app itself, which is no address of Grindr. */
type Opening = () => void;

const openings = new Map<string, Opening>();
/** The tap may have started the app, before the page was there to open. */
let waiting: string | null = null;

export const PLANS_DEEPLINK = "opengrind://plans";

export function opensOwnDeeplink(deeplink: string, open: Opening): () => void {
	openings.set(deeplink, open);
	if (waiting === deeplink) {
		waiting = null;
		open();
	}
	return () => {
		if (openings.get(deeplink) === open) openings.delete(deeplink);
	};
}

/** Whether it was one of ours. */
export function followOwnDeeplink(deeplink: string): boolean {
	if (!deeplink.startsWith("opengrind://")) return false;
	const open = openings.get(deeplink);
	if (open) open();
	else waiting = deeplink;
	return true;
}
