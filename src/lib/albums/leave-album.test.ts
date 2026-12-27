import { beforeEach, describe, expect, it, vi } from "vitest";

const { leaveAlbum, unshareAlbum, getAlbumsSharedBy } = vi.hoisted(() => ({
	leaveAlbum: vi.fn(),
	unshareAlbum: vi.fn(),
	getAlbumsSharedBy: vi.fn(),
}));
vi.mock("#lib/api/messaging/albums.ts", () => ({
	...{ leaveAlbum, unshareAlbum, getAlbumsSharedBy },
}));

const { removeOurAccess } = await import("./leave-album");
const { sharedWithUs } = await import("#lib/chat/shared-with-us.svelte.ts");

const album = (albumId: number, albumViewable = true) => ({
	...{ albumId, albumViewable },
});
const ids = {
	...{ albumId: 5, ownerProfileId: 10, ourProfileId: 1 },
	wait: () => Promise.resolve(),
};

describe("taking away our access to an album", () => {
	beforeEach(() => {
		vi.resetAllMocks();
		sharedWithUs.clear();
		vi.spyOn(console, "error").mockImplementation(() => undefined);
		vi.spyOn(console, "warn").mockImplementation(() => undefined);
		unshareAlbum.mockResolvedValue(undefined);
	});

	it("asks the way Grindr's app does, also for a locked one", async () => {
		getAlbumsSharedBy.mockResolvedValue([album(5, false)]);
		expect(await removeOurAccess(ids)).toBe(true);
		expect(leaveAlbum).toHaveBeenCalledWith(5);
		expect(unshareAlbum).not.toHaveBeenCalled();
		expect(sharedWithUs.hasLeft(5)).toBe(true);
	});

	it("takes only us off the list when that was refused", async () => {
		leaveAlbum.mockRejectedValue(new Error("403"));
		getAlbumsSharedBy.mockResolvedValue([]);
		expect(await removeOurAccess(ids)).toBe(true);
		expect(unshareAlbum).toHaveBeenCalledWith({
			...{ albumId: 5, profileIds: [1] },
		});
	});

	it("never says it worked when Grindr refused both", async () => {
		leaveAlbum.mockRejectedValue(new Error("first"));
		unshareAlbum.mockRejectedValue(new Error("second"));
		await expect(removeOurAccess(ids)).rejects.toThrow("first");
		expect(sharedWithUs.hasLeft(5)).toBe(false);
	});

	it("gives the list a moment, and says so when it stays", async () => {
		getAlbumsSharedBy
			.mockResolvedValueOnce([album(5)])
			.mockResolvedValue([]);
		expect(await removeOurAccess(ids)).toBe(true);
		getAlbumsSharedBy.mockReset();
		getAlbumsSharedBy.mockResolvedValue([album(5)]);
		expect(await removeOurAccess(ids)).toBe(false);
		expect(getAlbumsSharedBy).toHaveBeenCalledTimes(3);
		expect(sharedWithUs.hasLeft(5)).toBe(false);
	});

	it("opens again once he shares it again", async () => {
		getAlbumsSharedBy.mockResolvedValue([]);
		await removeOurAccess(ids);
		getAlbumsSharedBy.mockResolvedValue([album(5)]);
		await sharedWithUs.load(10);
		expect(sharedWithUs.hasLeft(5)).toBe(false);
	});
});
