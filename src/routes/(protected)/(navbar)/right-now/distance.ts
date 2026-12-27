import { type GridDistance, nearByPlace } from "#lib/grid/distance-filter.ts";
import type { RightNowFeedPost } from "./right-now-feed-state.svelte";

/** So many in a row that are too far, and loading on by itself stops. */
const ENOUGH = 60;
const ENOUGH_BY_DISTANCE = 10;

/** Grindr has no such limit here either, so the others are left out. */
export function postsWithin({
	posts,
	limit,
	ownPostId,
	byDistance,
}: {
	posts: readonly RightNowFeedPost[];
	limit: GridDistance | null;
	ownPostId: number | null;
	/** Whether they come from near to far. */
	byDistance: boolean;
}): RightNowFeedPost[] {
	if (limit === null) return [...posts];
	const near = nearByPlace({
		distances: posts.map(({ data }) => data.distance ?? null),
		metres: limit.metres,
	});
	return posts.filter(
		({ data }, index) =>
			data.id === ownPostId ||
			(data.distance === undefined
				? limit.hidden && (!byDistance || near(index))
				: data.distance <= limit.metres),
	);
}

/** Whether to stop looking for more, those after are likely too far as well. */
export function looksDone({
	posts,
	shown,
	byDistance,
}: {
	posts: readonly RightNowFeedPost[];
	shown: readonly RightNowFeedPost[];
	byDistance: boolean;
}): boolean {
	const last = shown.at(-1);
	const after =
		last === undefined
			? posts.length
			: posts.length - 1 - posts.indexOf(last);
	return after >= (byDistance ? ENOUGH_BY_DISTANCE : ENOUGH);
}
