import { beforeEach, describe, expect, it, vi } from "vitest";

import { albumFeedResponseSchema } from "#lib/model/messaging/albums.ts";

const getAlbumFeed = vi.hoisted(() => vi.fn());
vi.mock("#lib/api/messaging/albums.ts", () => ({ getAlbumFeed }));
const { AlbumFeed } = await import("./album-feed.svelte");

const parsed = (albums: object[]) =>
	albumFeedResponseSchema.parse({ profileFeeds: [], sharedAlbums: albums })
		.sharedAlbums;
const album = (albumId: number, hasUnseenContent = false) => ({
	...{ albumId, ownerProfileId: 7, hasUnseenContent, videoCount: 1 },
	...{ albumViewable: true, expiresAt: null, imageCount: 2 },
});

beforeEach(() => {
	getAlbumFeed.mockReset();
	getAlbumFeed.mockResolvedValue(parsed([album(1, true), album(2)]));
});

describe("the page with shared albums", () => {
	it("keeps what it can read of an answer", () => {
		const [one, ...others] = parsed([
			{ albumId: 1, ownerProfileId: 7, coverContent: { location: 5 } },
			{ nonsense: true },
		]);
		expect(others).toEqual([]);
		expect(one).toMatchObject({ coverContent: null, imageCount: 0 });
	});

	it("counts new ones until they are opened", async () => {
		const feed = new AlbumFeed();
		await feed.check();
		expect(feed.newCount).toBe(1);
		feed.setFilters({ onlyNew: true });
		expect(feed.albums.map(({ albumId }) => albumId)).toEqual([1]);
		feed.opened(feed.albums[0]!);
		expect(feed.newCount).toBe(0);
		expect(feed.albums).toEqual([]);
		expect(getAlbumFeed).toHaveBeenCalledTimes(1);
	});

	it("asks again only after a while, and for every other filter", async () => {
		const feed = new AlbumFeed();
		await feed.check();
		await feed.check();
		expect(getAlbumFeed).toHaveBeenCalledTimes(1);
		feed.setFilters({ isOnline: true });
		expect(getAlbumFeed).toHaveBeenLastCalledWith({
			...{ isFavorite: false, isOnline: true, onlyVideo: false },
		});
	});

	it("shows a failure once and does not repeat it by itself", async () => {
		vi.spyOn(console, "error").mockImplementation(() => undefined);
		getAlbumFeed.mockRejectedValue(new Error("no"));
		const feed = new AlbumFeed();
		await feed.check();
		await feed.check();
		expect(feed.loaded).toBe(false);
		expect(feed.error).toBeInstanceOf(Error);
		expect(getAlbumFeed).toHaveBeenCalledTimes(1);
	});
});
