import { expect, it, vi } from "vitest";

import type { ApiResponseMessage } from "#lib/model/messaging/messages.ts";
import { savingOf } from "./saving";

const { getSingleMessage } = vi.hoisted(() => ({ getSingleMessage: vi.fn() }));
const { getAlbumsSharedBy } = vi.hoisted(() => ({
	getAlbumsSharedBy: vi.fn(),
}));
vi.mock("#lib/api/messaging/albums.ts", () => ({
	getAlbumsSharedBy,
	getAlbumContent: () => Promise.resolve({ albumName: "Beach", content: [] }),
}));
vi.mock("#lib/api/messaging/messages.ts", () => ({
	getSingleMessage,
	getConversationMessages: vi.fn(),
	ConversationUnavailableError: class extends Error {},
}));

const US = 1;
const peer = { profileId: 2, name: "Theo" };
const message = (type: string, body: object, senderId = 2) =>
	({
		...{ type, body, senderId, unsent: false },
		...{ messageId: "m", conversationId: "1:2" },
	}) as ApiResponseMessage;
const saving = (one: ApiResponseMessage) =>
	savingOf({ message: one, peer, ourProfileId: US });

it("saves a single photo with a fresh link, his and ours apart", async () => {
	const photo = { url: "old", width: 1, height: 1 };
	getSingleMessage.mockResolvedValue({
		message: message("Image", { ...photo, url: "fresh" }),
	});
	const his = await saving(message("Image", photo))!.load();
	expect(his.sources).toEqual([{ origin: "m", url: "fresh", video: false }]);
	expect(his.group).toMatchObject({ id: "chat-2", person: "Theo" });
	const ours = await saving(message("Image", photo, US))!.load();
	expect(ours.group).toMatchObject({ id: "chat-mine", source: "mine" });
});

it("knows whose photo it is before his profile is there", async () => {
	const photo = { url: "old", width: 1, height: 1 };
	getSingleMessage.mockResolvedValue({ message: message("Image", photo) });
	const his = savingOf({
		...{ message: message("Image", photo), peer: null },
		ourProfileId: US,
	});
	expect(his?.groupId).toBe("chat-2");
	const { group } = await his!.load();
	expect(group).toMatchObject({ source: "received", profileId: 2 });
});

it("offers nothing for what has a limit", () => {
	const album = {
		...{ albumId: 5, ownerProfileId: 2, isViewable: true },
		...{ expiresAt: null, expirationType: "INDEFINITE" },
	};
	expect(saving(message("Album", album))?.album).toBe(true);
	expect(
		saving(
			message("ExpiringAlbumV2", { ...album, expirationType: "ONCE" }),
		),
	).toBeNull();
	expect(saving(message("ExpiringImage", { url: "x" }))).toBeNull();
	expect(saving(message("Video", { url: "x", maxViews: 1 }))).toBeNull();
	expect(
		saving(message("Video", { url: "x", maxViews: 2_147_483_647 })),
	).not.toBeNull();
});

it("saves an album of ours however it was shared", () => {
	const ours = {
		...{ albumId: 5, ownerProfileId: US, isViewable: false },
		...{ expiresAt: 9, expirationType: "ONCE" },
	};
	expect(saving(message("Album", ours, US))?.album).toBe(true);
});

it("asks which limit he chose before an album is saved", async () => {
	const album = saving(
		message("Album", {
			...{ albumId: 5, ownerProfileId: 2, isViewable: true },
			expiresAt: null,
		}),
	)!;
	const listed = (expirationType: string | null) =>
		getAlbumsSharedBy.mockResolvedValueOnce([
			{ albumId: 5, expirationType },
		]);
	listed("TEN_MINUTES");
	await expect(album.load()).rejects.toMatchObject({ limit: "TEN_MINUTES" });
	listed("INDEFINITE");
	expect((await album.load()).group.title).toBe("Beach");
	getAlbumsSharedBy.mockRejectedValueOnce(new Error("offline"));
	expect((await album.load()).group.title).toBe("Beach");
});
