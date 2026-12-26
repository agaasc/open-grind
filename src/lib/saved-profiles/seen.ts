import type { Seen } from "./model";

/** Tells of people as they come from Grindr, without knowing who listens. */
type Listener = (seen: Seen[]) => void;
const listeners = new Set<Listener>();

export function onSeen(listener: Listener): () => void {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
}

export function announceSeen(seen: Seen[]): void {
	if (seen.length > 0) for (const listener of listeners) listener(seen);
}

type Missing = { profileId: number; by: "us" | "them" | "nobody" };
const missingListeners = new Set<(missing: Missing) => void>();

export function onMissing(listener: (missing: Missing) => void): () => void {
	missingListeners.add(listener);
	return () => {
		missingListeners.delete(listener);
	};
}

/** Grindr does not show him: blocked by us, by him, or for another reason. */
export function announceMissing(missing: Missing): void {
	for (const listener of missingListeners) listener(missing);
}
