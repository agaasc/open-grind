import { beforeEach, expect, it, vi } from "vitest";

const { getConversationMessages } = vi.hoisted(() => ({
	getConversationMessages: vi.fn(),
}));
vi.mock("#lib/api/messaging/messages.ts", () => ({ getConversationMessages }));
vi.mock("#lib/api/messaging/albums.ts", () => ({
	getAlbumContent: vi.fn(),
	getAlbumsSharedBy: vi.fn(),
}));

import { ChatPhotos } from "./chat-photos.svelte";

const [HE, US] = [2, 1];
const message = (
	messageId: string,
	type: string,
	body = {},
	senderId = HE,
) => ({
	...{ messageId, type, senderId, unsent: false, timestamp: 1 },
	body: { url: `https://x/${messageId}`, width: 1, height: 1, ...body },
});
const open = () =>
	new ChatPhotos({
		...{ profileId: HE, ourProfileId: US },
		wait: () => Promise.resolve(),
	});

beforeEach(() => getConversationMessages.mockReset());

it("offers only photos he sent to be kept, newest first", async () => {
	getConversationMessages
		.mockResolvedValueOnce({
			messages: [
				message("9", "Image"),
				message("8", "ExpiringImage"),
				message("7", "Image", {}, US),
				message("6", "Video", { maxViews: null }),
				{ ...message("5", "Image"), unsent: true },
				message("4", "Image"),
			],
		})
		.mockResolvedValueOnce({ messages: [message("3", "Image")] })
		.mockResolvedValue({ messages: [] });
	const chat = open();
	await chat.more();
	expect(chat.photos.map(({ origin }) => origin)).toEqual(["9", "4", "3"]);
	expect(chat.done).toBe(true);
	expect(getConversationMessages).toHaveBeenNthCalledWith(2, {
		...{ conversationId: "1:2", pageKey: "4" },
	});
	await chat.more();
	expect(getConversationMessages).toHaveBeenCalledTimes(3);
});

it("stops after a few pages until more is asked for, and goes on after a failure", async () => {
	let id = 100;
	getConversationMessages.mockImplementation(() =>
		Promise.resolve({ messages: [message(String(id--), "Text")] }),
	);
	const chat = open();
	await chat.more();
	expect(getConversationMessages).toHaveBeenCalledTimes(5);
	expect([chat.done, chat.loading]).toEqual([false, false]);
	vi.spyOn(console, "error").mockImplementation(() => {});
	getConversationMessages.mockRejectedValueOnce(new Error("offline"));
	await chat.more();
	expect(chat.failed).toBe(true);
	await chat.more();
	expect(chat.failed).toBe(false);
	expect(getConversationMessages).toHaveBeenCalledTimes(11);
	chat.stop();
	await chat.more();
	expect(getConversationMessages).toHaveBeenCalledTimes(11);
});
