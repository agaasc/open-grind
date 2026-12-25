import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "#lib/api/api-error.ts";
import { noteChatChange } from "./changes";
import { ChatCacheState } from "./chat-cache-state.svelte";
import { Pacer } from "./pace";
import type { CachedChat, CacheState } from "./model";
import type { ChatCacheStore } from "./store";

const {
	getConversations,
	getConversationMessages,
	ConversationUnavailableError,
} = vi.hoisted(() => ({
	getConversations: vi.fn(),
	getConversationMessages: vi.fn(),
	ConversationUnavailableError: class extends Error {},
}));

vi.mock("#lib/api/messaging/conversations.ts", () => ({ getConversations }));
vi.mock("#lib/api/messaging/messages.ts", () => ({
	getConversationMessages,
	ConversationUnavailableError,
}));
vi.mock("#lib/ws.svelte.ts", () => ({
	chatV1ConversationDeleteEventSchema: {},
	chatV1MessageSentEventSchema: {},
	stopListening: () => {},
	ws: { on: () => Promise.resolve(() => {}) },
}));

const US = 1;
const PAGE = 3;

type Server = Map<string, { name: string; count: number; pinned?: boolean }>;

let server: Server;
let inboxPageSize: number;

function message({ chat, n }: { chat: string; n: number }) {
	return {
		messageId: `${chat}-${n}`,
		conversationId: chat,
		senderId: n % 2 === 0 ? US : 2,
		timestamp: n * 10,
		type: "Text",
		unsent: false,
		body: { text: `text ${n}` },
	};
}

function serve() {
	getConversations.mockImplementation(({ page }: { page: number }) => {
		const all = [...server].sort(
			([, a], [, b]) =>
				Number(b.pinned ?? false) - Number(a.pinned ?? false) ||
				b.count - a.count,
		);
		const start = (page - 1) * inboxPageSize;
		return Promise.resolve({
			entries: all
				.slice(start, start + inboxPageSize)
				.map(([conversationId, { name, count, pinned = false }]) => ({
					data: {
						conversationId,
						name,
						pinned,
						participants: [
							{ profileId: 2, primaryMediaHash: null },
						],
						lastActivityTimestamp: count * 10,
					},
				})),
			nextPage: start + inboxPageSize < all.length ? page + 1 : null,
		});
	});
	getConversationMessages.mockImplementation(
		({
			conversationId,
			pageKey,
		}: {
			conversationId: string;
			pageKey?: string;
		}) => {
			const newest = pageKey
				? Number(pageKey.split("-")[1]) - 1
				: server.get(conversationId)!.count;
			const messages = [];
			for (let n = newest; n > 0 && messages.length < PAGE; n--)
				messages.push(message({ chat: conversationId, n }));
			return Promise.resolve({ messages });
		},
	);
}

function memoryStore() {
	const chats = new Map<string, CachedChat>();
	const held: { state: CacheState | null } = { state: null };
	const store: ChatCacheStore = {
		load: () =>
			Promise.resolve({
				chats: structuredClone([...chats.values()]),
				state: held.state,
			}),
		saveChat: (chat) => {
			chats.set(chat.id, structuredClone(chat));
			return Promise.resolve();
		},
		saveState: (state) => {
			held.state = state;
			return Promise.resolve();
		},
		removeChat: (id) => {
			chats.delete(id);
			return Promise.resolve();
		},
		size: () => Promise.resolve(chats.size * 100),
		clear: () => {
			chats.clear();
			held.state = null;
			return Promise.resolve();
		},
	};
	return { store, chats };
}

const caches: ChatCacheState[] = [];

function open(
	store: ChatCacheStore,
	options: { paused?: boolean; visible?: () => boolean } = {},
) {
	const cache = new ChatCacheState({
		ourProfileId: US,
		store,
		pacer: new Pacer({ wait: () => Promise.resolve() }),
		...options,
	});
	caches.push(cache);
	return cache;
}

function idsOf(cache: ChatCacheState, chat: string) {
	return cache.chat(chat)?.messages.map(({ id }) => id);
}

function everyId(chat: string) {
	const { count } = server.get(chat)!;
	return Array.from({ length: count }, (_, i) => `${chat}-${count - i}`);
}

beforeEach(() => {
	inboxPageSize = 2;
	server = new Map([
		["a", { name: "Nikos", count: 8 }],
		["b", { name: "Theo", count: 4 }],
		["c", { name: "Marco", count: 1 }],
	]);
	serve();
});

afterEach(async () => {
	await Promise.all(caches.splice(0).map((cache) => cache.destroy()));
	vi.clearAllMocks();
	vi.useRealTimers();
});

describe("the first run", () => {
	it("caches every message of every chat", async () => {
		const { store, chats } = memoryStore();
		const cache = open(store);
		await cache.sync();

		for (const id of ["a", "b", "c"])
			expect(idsOf(cache, id)).toEqual(everyId(id));
		expect(cache.phase).toBe("done");
		expect(cache.found).toBe(3);
		expect(cache.cached).toBe(3);
		expect(cache.messageCount).toBe(13);
		expect(cache.sizeBytes).toBe(300);
		expect(chats.get("a")?.messages).toHaveLength(8);
	});

	it("starts with the chat that was active last", async () => {
		await open(memoryStore().store).sync();

		expect(getConversationMessages.mock.calls[0]![0].conversationId).toBe(
			"a",
		);
	});

	it("keeps who wrote a message", async () => {
		const cache = open(memoryStore().store);
		await cache.sync();

		expect(cache.chat("b")?.messages[0]).toEqual({
			id: "b-4",
			at: 40,
			mine: true,
			text: "text 4",
		});
	});
});

describe("later starts", () => {
	it("asks for one inbox page and nothing else when nothing changed", async () => {
		const { store } = memoryStore();
		await open(store).sync();
		vi.clearAllMocks();

		const cache = open(store);
		await cache.sync();

		expect(getConversations).toHaveBeenCalledTimes(1);
		expect(getConversationMessages).not.toHaveBeenCalled();
		expect(cache.messageCount).toBe(13);
		expect(cache.phase).toBe("done");
	});

	it("reads back to what it had, past several new pages", async () => {
		const { store } = memoryStore();
		await open(store).sync();
		server.get("b")!.count = 15;
		vi.clearAllMocks();

		const cache = open(store);
		await cache.sync();

		expect(idsOf(cache, "b")).toEqual(everyId("b"));
		expect(
			getConversationMessages.mock.calls.every(
				([{ conversationId }]) => conversationId === "b",
			),
		).toBe(true);
	});

	it("finds messages missed before one that arrived live", async () => {
		const { store } = memoryStore();
		await open(store).sync();
		server.get("b")!.count = 12;

		const cache = open(store);
		await vi.waitFor(() => expect(cache.found).toBe(3));
		noteChatChange({
			type: "message",
			message: message({ chat: "b", n: 12 }) as never,
		});
		await cache.sync();

		expect(idsOf(cache, "b")).toEqual(everyId("b"));
	});

	it("isn't fooled by an unchanged pinned chat on top", async () => {
		server.get("c")!.pinned = true;
		inboxPageSize = 1;
		const { store } = memoryStore();
		await open(store).sync();
		server.get("a")!.count = 9;

		const cache = open(store);
		await cache.sync();

		expect(idsOf(cache, "a")).toEqual(everyId("a"));
	});

	it("remembers listed chats when the app closes before they are cached", async () => {
		const { store } = memoryStore();
		let visible = true;
		getConversationMessages.mockImplementationOnce(() => {
			visible = false;
			return Promise.resolve({ messages: [] });
		});
		await open(store, { visible: () => visible }).sync();

		const cache = open(store);
		await cache.sync();

		for (const id of ["a", "b", "c"])
			expect(idsOf(cache, id)).toEqual(everyId(id));
	});

	it("carries on after stopping halfway through a chat", async () => {
		const { store } = memoryStore();
		let visible = true;
		const first = open(store, { visible: () => visible });
		getConversationMessages.mockImplementationOnce(() => {
			visible = false;
			return Promise.resolve({
				messages: [message({ chat: "a", n: 8 })],
			});
		});
		await first.sync();
		expect(first.phase).not.toBe("done");

		visible = true;
		await first.sync();
		expect(idsOf(first, "a")).toEqual(everyId("a"));
	});
});

describe("changes while the app runs", () => {
	async function synced() {
		const { store, chats } = memoryStore();
		const cache = open(store);
		await cache.sync();
		return { cache, chats };
	}

	it("adds a new message at once", async () => {
		const { cache } = await synced();
		noteChatChange({
			type: "message",
			message: message({ chat: "c", n: 2 }) as never,
		});

		expect(idsOf(cache, "c")).toEqual(["c-2", "c-1"]);
		expect(cache.cached).toBe(3);
	});

	it("forgets the words of an unsent message", async () => {
		const { cache } = await synced();
		noteChatChange({
			type: "messageUnsent",
			conversationId: "c",
			messageId: "c-1",
		});

		expect(cache.chat("c")?.messages[0]?.text).toBeNull();
	});

	it("drops a deleted message and a deleted chat", async () => {
		const { cache, chats } = await synced();
		noteChatChange({
			type: "messageDeleted",
			conversationId: "b",
			messageId: "b-4",
		});
		noteChatChange({ type: "chatDeleted", conversationId: "c" });

		expect(idsOf(cache, "b")).toEqual(["b-3", "b-2", "b-1"]);
		expect(cache.chat("c")).toBeUndefined();
		await vi.waitFor(() => expect(chats.has("c")).toBe(false));
	});
});

describe("trouble", () => {
	const refusal = (kind: "RateLimited" | "Http") =>
		new ApiError({
			message: "no",
			request: { method: "GET", path: "/" },
			kind,
		});

	it("waits when the server says to slow down, and doubles the wait", async () => {
		vi.useFakeTimers();
		getConversations.mockRejectedValue(refusal("RateLimited"));
		const cache = open(memoryStore().store);
		await cache.sync();

		expect(cache.phase).toBe("waiting");
		expect(getConversations).toHaveBeenCalledTimes(1);
		await vi.advanceTimersByTimeAsync(60_000);
		expect(getConversations).toHaveBeenCalledTimes(2);
		await vi.advanceTimersByTimeAsync(60_000);
		expect(getConversations).toHaveBeenCalledTimes(2);
		await vi.advanceTimersByTimeAsync(60_000);
		expect(getConversations).toHaveBeenCalledTimes(3);
	});

	it("skips a chat it can't read and still caches the others", async () => {
		const answer = getConversationMessages.getMockImplementation()!;
		getConversationMessages.mockImplementation((asked) =>
			asked.conversationId === "a"
				? Promise.reject(new TypeError("odd"))
				: answer(asked),
		);
		const cache = open(memoryStore().store);
		await cache.sync();

		expect(cache.cached).toBe(2);
		expect(cache.phase).toBe("waiting");
	});

	it("counts a chat that is gone as finished", async () => {
		const answer = getConversationMessages.getMockImplementation()!;
		getConversationMessages.mockImplementation((asked) =>
			asked.conversationId === "a"
				? Promise.reject(new ConversationUnavailableError())
				: answer(asked),
		);
		const cache = open(memoryStore().store);
		await cache.sync();

		expect(cache.phase).toBe("done");
		expect(cache.cached).toBe(3);
	});
});

describe("control", () => {
	it("asks for nothing while paused, and goes on when resumed", async () => {
		const cache = open(memoryStore().store, { paused: true });
		await cache.sync();
		expect(getConversations).not.toHaveBeenCalled();

		cache.resume();
		await vi.waitFor(() => expect(cache.phase).toBe("done"));
	});

	it("clears everything and stays empty while paused", async () => {
		const { store, chats } = memoryStore();
		const cache = open(store);
		await cache.sync();
		cache.pause();
		await cache.clear();

		expect(cache.chats).toEqual([]);
		expect(chats.size).toBe(0);
		expect(cache.sizeBytes).toBe(0);
		expect(cache.phase).toBe("paused");
	});
});
