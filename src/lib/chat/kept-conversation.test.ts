import { beforeEach, describe, expect, it, vi } from "vitest";

import type { CachedChat } from "#lib/chat-cache/model.ts";

const OUR_ID = 1;
const PEER_ID = 2;
const ID = "1:2";

const { held, take, load } = vi.hoisted(() => ({
	held: {
		cached: undefined as unknown,
		copies: [] as unknown[],
	},
	take: vi.fn(),
	load: vi.fn(() => Promise.resolve()),
}));

vi.mock("#lib/chat-cache/chat-cache.svelte.ts", () => ({
	chatCache: () => ({ chat: () => held.cached }),
}));
vi.mock("#lib/old-chats/old-chats.svelte.ts", () => ({
	oldChats: { account: () => ({ chats: held.copies }), load, take },
	newestIn: (chat: CachedChat) => chat.messages[0]?.at ?? 0,
	oldFaceUrl: () => null,
	oldMediaUrl: ({ id }: { id: string }) => `kept://${id}`,
}));

const { NOT_KEPT, asConversation, keptConversation } =
	await import("./kept-conversation");

const chat = (messages: CachedChat["messages"]): CachedChat => ({
	...{ kind: "chat", id: ID, name: "Example", profileId: PEER_ID },
	...{ photo: null, lastActivity: 0, messages, headAt: 0, syncedTo: 0 },
	...{ olderKey: null, complete: true },
});
const text = (id: string, at: number, mine = false) => ({
	...{ id, at, mine, text: id },
});

beforeEach(() => {
	held.cached = undefined;
	held.copies = [];
	take.mockReset();
	load.mockReset().mockResolvedValue(undefined);
});

describe("a chat from this device", () => {
	it("looks like one from Grindr", () => {
		const size = { width: 30, height: 40 };
		const messages = asConversation({
			chat: chat([
				text("t", 5, true),
				{
					...text("p", 4),
					text: null,
					media: { type: "photo", ...size },
				},
				{
					...text("v", 3),
					text: null,
					media: { type: "video" },
				} as never,
				{
					...text("a", 2),
					text: null,
					media: { type: "audio" },
				} as never,
				{ ...text("x", 1), text: null },
			]),
			...{ ourProfileId: OUR_ID, profileId: PEER_ID },
			urlOf: (id) => `kept://${id}`,
		});
		expect(messages.map(({ type }) => type)).toEqual([
			...["Text", "Image", "Video", "Audio", "Unknown"],
		]);
		expect(messages.map(({ senderId }) => senderId)).toEqual([
			...[OUR_ID, PEER_ID, PEER_ID, PEER_ID, PEER_ID],
		]);
		expect(messages[0]!.body).toEqual({ text: "t" });
		expect(messages[1]!.body).toMatchObject({ url: "kept://p", ...size });
		expect(messages[2]!.body).toMatchObject({ url: "kept://v" });
		expect(messages[4]!.body).toBe(NOT_KEPT);
	});

	it("is absent when nothing was saved", async () => {
		const ask = { conversationId: ID, ourProfileId: OUR_ID };
		expect(await keptConversation(ask)).toBeNull();
		held.cached = chat([]);
		expect(await keptConversation(ask)).toBeNull();
		expect(take).not.toHaveBeenCalled();
	});

	it("takes a lasting copy of what only the cache has", async () => {
		held.cached = chat([text("new", 9)]);
		held.copies = [chat([text("old", 3)])];
		take.mockImplementation(() => {
			held.copies = [held.cached];
			return Promise.resolve(1);
		});
		const kept = await keptConversation({
			...{ conversationId: ID, ourProfileId: OUR_ID },
		});
		expect(take).toHaveBeenCalledOnce();
		expect(kept?.messages[0]?.messageId).toBe("new");
		expect(kept?.profile).toMatchObject({ profileId: 2, name: "Example" });
	});

	it("still opens when the copy cannot be made", async () => {
		vi.spyOn(console, "warn").mockImplementation(() => {});
		held.cached = chat([text("new", 9)]);
		take.mockRejectedValue(new Error("full"));
		const kept = await keptConversation({
			...{ conversationId: ID, ourProfileId: OUR_ID },
		});
		expect(kept?.messages).toHaveLength(1);
	});
});
