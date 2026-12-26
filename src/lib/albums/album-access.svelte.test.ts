import { beforeEach, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
	getMyAlbums: vi.fn(),
	getAlbumShares: vi.fn(),
	unshareAlbum: vi.fn(),
}));
vi.mock("#lib/api/messaging/albums.ts", () => api);

import { albumShares } from "#lib/chat/album-shares.svelte.ts";
import { AlbumAccess } from "./album-access.svelte";

const people: Record<number, number[]> = { 1: [10, 11], 2: [11, 12], 3: [] };

beforeEach(() => {
	albumShares.clear();
	vi.resetAllMocks();
	vi.spyOn(console, "error").mockImplementation(() => {});
	api.getMyAlbums.mockResolvedValue({
		albums: [1, 2, 3].map((albumId) => ({
			...{ albumId, albumName: `Album ${albumId}` },
		})),
	});
	api.getAlbumShares.mockImplementation((albumId: number) =>
		Promise.resolve({ profileIds: people[albumId] }),
	);
	api.unshareAlbum.mockResolvedValue(undefined);
});

it("knows who can open what, and takes it back from one person", async () => {
	const access = new AlbumAccess();
	await access.load();
	expect(access.people.sort()).toEqual([10, 11, 12]);
	expect(access.seenBy(11).map(({ albumId }) => albumId)).toEqual([1, 2]);
	await access.stop([11]);
	expect(api.unshareAlbum.mock.calls).toEqual([
		[{ albumId: 1, profileIds: [11] }],
		[{ albumId: 2, profileIds: [11] }],
	]);
	expect(access.people.sort()).toEqual([10, 12]);
});

it("still shows those from whom it could not be taken", async () => {
	const access = new AlbumAccess();
	await access.load();
	api.unshareAlbum
		.mockResolvedValueOnce(undefined)
		.mockRejectedValue(new Error("no"));
	await expect(access.stop(access.people)).rejects.toThrow();
	expect(access.people.sort()).toEqual([11, 12]);
});

it("says so when Grindr does not answer", async () => {
	api.getAlbumShares.mockRejectedValue(new Error("offline"));
	const access = new AlbumAccess();
	await access.load();
	expect(access.error).toBeInstanceOf(Error);
	expect(access.loading).toBe(false);
});
