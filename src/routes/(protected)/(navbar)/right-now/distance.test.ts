import { expect, it } from "vitest";

import { looksDone, postsWithin } from "./distance";
import type { RightNowFeedPost } from "./right-now-feed-state.svelte";

const post = (id: number, distance?: number) =>
	({ data: { id, distance } }) as RightNowFeedPost;
const posts = [post(1, 900), post(2, 5000), post(3), post(4, 200)];
const ids = (hidden: boolean, ownPostId: number | null = null) =>
	postsWithin({
		byDistance: false,
		posts,
		limit: { metres: 1000, hidden },
		ownPostId,
	}).map(({ data }) => data.id);

it("leaves out posts from too far away, but never the own one", () => {
	expect(ids(false)).toEqual([1, 4]);
	expect(ids(true)).toEqual([1, 3, 4]);
	expect(ids(false, 2)).toEqual([1, 2, 4]);
	expect(
		postsWithin({ byDistance: false, posts, limit: null, ownPostId: null }),
	).toHaveLength(4);
});

it("goes by the place in the list for hidden distances, once sorted", () => {
	const sorted = [post(1, 100), post(2), post(3, 5000), post(4, 6000), post(5)];
	const shown = (byDistance: boolean) =>
		postsWithin({
			...{ posts: sorted, ownPostId: null, byDistance },
			limit: { metres: 1000, hidden: true },
		}).map(({ data }) => data.id);
	expect(shown(false)).toEqual([1, 2, 5]);
	expect(shown(true)).toEqual([1]);
});

it("stops looking once enough in a row were too far", () => {
	const far = Array.from({ length: 12 }, (_, id) => post(id + 10, 9000));
	const all = [post(1, 1), ...far];
	const done = (byDistance: boolean) =>
		looksDone({ posts: all, shown: all.slice(0, 1), byDistance });
	expect(done(true)).toBe(true);
	expect(done(false)).toBe(false);
});
