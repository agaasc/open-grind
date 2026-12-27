import type { GridProfile } from "./grid";

export type GridDistance = {
	metres: number;
	/** People who do not show how far they are. */
	hidden: boolean;
};

const SURE_AFTER = 10;

/**
 * Grindr has no such limit, but its grid goes from near to far. So whoever
 * follows someone too far away is too far as well, also while his own distance
 * is not loaded yet.
 */
export function withinDistance({
	profiles,
	limit: { metres, hidden },
}: {
	profiles: readonly GridProfile[];
	limit: GridDistance;
}): Set<number> {
	const within = new Set<number>();
	let lastWasNear = true;
	for (const profile of profiles) {
		if (profile.type === "lazy") {
			if (lastWasNear) within.add(profile.id);
		} else if (profile.distance === null) {
			if (hidden) within.add(profile.id);
		} else {
			lastWasNear = profile.distance <= metres;
			if (lastWasNear) within.add(profile.id);
		}
	}
	return within;
}

/** Whether loading more would only bring people who are too far away. */
export function isPastDistance({
	profiles,
	metres,
}: {
	profiles: readonly GridProfile[];
	metres: number;
}): boolean {
	const last = profiles
		.flatMap((profile) =>
			profile.type === "rendered" && profile.distance !== null
				? [profile.distance]
				: [],
		)
		.slice(-SURE_AFTER);
	return (
		last.length === SURE_AFTER &&
		last.every((distance) => distance > metres)
	);
}
