import { beforeEach, describe, expect, it, vi } from "vitest";

const { leaveAlbum, unshareAlbum, getAlbumsSharedBy } = vi.hoisted(() => ({
	leaveAlbum: vi.fn(),
	unshareAlbum: vi.fn(),
	getAlbumsSharedBy: vi.fn(),
}));
vi.mock("#lib/api/messaging/albums.ts", () => ({
	...{ leaveAlbum, unshareAlbum, getAlbumsSharedBy },
}));

const { giveBackAlbum } = await import("./leave-album");

const album = (albumId: number) => ({ albumId, albumViewable: true });
const ids = { albumId: 5, ownerProfileId: 10, ourProfileId: 1 };

describe("giving an album back", () => {
	beforeEach(() => {
		vi.resetAllMocks();
		vi.spyOn(console, "error").mockImplementation(() => undefined);
	});

	it("asks for nothing when there is no access any more", async () => {
		getAlbumsSharedBy.mockResolvedValue([album(6)]);
		expect(await giveBackAlbum(ids)).toBe(true);
		expect(unshareAlbum).not.toHaveBeenCalled();
	});

	it("takes only us off the list", async () => {
		getAlbumsSharedBy
			.mockResolvedValueOnce([album(5)])
			.mockResolvedValue([]);
		expect(await giveBackAlbum(ids)).toBe(true);
		expect(unshareAlbum).toHaveBeenCalledWith({
			...{ albumId: 5, profileIds: [1] },
		});
		expect(leaveAlbum).not.toHaveBeenCalled();
	});

	it("tries the other way when that was refused", async () => {
		unshareAlbum.mockRejectedValue(new Error("403"));
		getAlbumsSharedBy
			.mockResolvedValueOnce([album(5)])
			.mockResolvedValueOnce([album(5)])
			.mockResolvedValue([]);
		expect(await giveBackAlbum(ids)).toBe(true);
		expect(leaveAlbum).toHaveBeenCalledWith(5);
	});

	it("says so when Grindr keeps the access, whatever it answered", async () => {
		getAlbumsSharedBy.mockResolvedValue([album(5)]);
		expect(await giveBackAlbum(ids)).toBe(false);
	});
});
