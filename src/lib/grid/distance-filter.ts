import type { GridProfile } from "./grid";

export type GridDistance = {
	metres: number;
	/** People who do not show how far they are. */
	hidden: boolean;
};

const SURE_AFTER = 10;
/** So many before and after him tell how far someone is. */
const NEIGHBORS = 2;

/**
 * Whether someone who hides his distance is near, by the people before and
 * after him in a list from near to far. More than one of them, because someone
 * boosted is out of order.
 */
export function nearByPlace({
	distances,
	metres,
}: {
	distances: readonly (number | null)[];
	metres: number;
}): (index: number) => boolean {
	const known = distances.flatMap((distance, index) =>
		distance === null ? [] : [{ index, near: distance <= metres }],
	);
	return (index) => {
		const next = known.findIndex((one) => one.index > index);
		const after = next === -1 ? known.length : next;
		const around = known.slice(
			Math.max(0, after - NEIGHBORS),
			after + NEIGHBORS,
		);
		return around.filter(({ near }) => near).length * 2 >= around.length;
	};
}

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
	const near = nearByPlace({
		distances: profiles.map((profile) =>
			profile.type === "rendered" ? profile.distance : null,
		),
		metres,
	});
	for (const [index, profile] of profiles.entries()) {
		if (profile.type === "lazy") {
			if (lastWasNear) within.add(profile.id);
		} else if (profile.distance === null) {
			if (hidden && !profile.saved && near(index)) within.add(profile.id);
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
