import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "#lib/api/api-error.ts";
import { markDeletedHere, noteChatChange } from "./changes";
import { ChatCacheState } from "./chat-cache-state.svelte";
import { Pacer } from "./pace";
import type { KeptChat } from "./kept";
import type { CachedChat, CacheState } from "./model";
import type { ChatCacheStore } from "./store";

const {
	getConversations,
	getConversationMessages,
	ConversationUnavailableError,
	readProfile,
	wsHandlers,
} = vi.hoisted(() => ({
	wsHandlers: new Map<string, (event: { payload: unknown }) => void>(),
	readProfile: vi.fn(),
	getConversations: vi.fn(),
	getConversationMessages: vi.fn(),
	ConversationUnavailableError: class extends Error {},
}));

vi.mock("#lib/api/messaging/conversations.ts", () => ({ getConversations }));
vi.mock("#lib/api/messaging/messages.ts", () => ({
	getConversationMessages,
	ConversationUnavailableError,
}));
vi.mock("#lib/api/users/profiles.ts", () => ({ readProfile }));
vi.mock("#lib/ws.svelte.ts", () => ({
	chatV1ConversationDeleteEventSchema: {},
	chatV1MessageSentEventSchema: {},
	stopListening: () => {},
	ws: {
		on: (
			type: string,
			_schema: unknown,
			handler: (event: { payload: unknown }) => void,
		) => {
			wsHandlers.set(type, handler);
			return Promise.resolve(() => {});
		},
	},
}));

const US = 1;
const PAGE = 3;

type Server = Map<string, { name: string; count: number; pinned?: boolean }>;

let server: Server;
let inboxPageSize: number;

let photos: Set<string>;
/** Profile photos by chat. */
let faces: Map<string, string>;

function message({ chat, n }: { chat: string; n: number }) {
	return {
		messageId: `${chat}-${n}`,
		conversationId: chat,
		senderId: n % 2 === 0 ? US : 2,
		timestamp: n * 10,
		type: "Text",
		unsent: false,
		body: { text: `text ${n}` },
		...(photos.has(`${chat}-${n}`) && {
			type: "Image",
			body: { url: `https://x/${chat}-${n}`, width: 3, height: 4 },
		}),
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
							{
								profileId: 2,
								primaryMediaHash:
									faces.get(conversationId) ?? null,
							},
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
	const media = { kept: new Set<string>(), refused: new Set<string>() };
	/** What a backup brought to the device. */
	const brought = new Map<string, KeptChat>();
	const store: ChatCacheStore = {
		keepMedia: ({ id }) => {
			if (media.refused.has(id)) return Promise.reject(new Error("no"));
			media.kept.add(id);
			return Promise.resolve();
		},
		removeMedia: (ids) => {
			for (const id of ids) media.kept.delete(id);
			return Promise.resolve();
		},
		kept: ({ id, media: wanted }) => {
			const found = brought.get(id);
			if (found === undefined) return Promise.resolve(null);
			const ids = wanted ? found.media : [];
			for (const one of ids) media.kept.add(one);
			return Promise.resolve(
				structuredClone({ chat: found.chat, media: ids }),
			);
		},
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
	return { store, chats, media, brought };
}

const caches: ChatCacheState[] = [];

function open(
	store: ChatCacheStore,
	options: {
		paused?: boolean;
		visible?: () => boolean;
		media?: () => boolean;
		keepClosed?: (chat: CachedChat) => Promise<void>;
		keepRestored?: (chat: CachedChat) => Promise<void>;
	} = {},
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
	photos = new Set();
	faces = new Map();
	readProfile.mockReset().mockResolvedValue(null);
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
	async function synced(options: Parameters<typeof open>[1] = {}) {
		const { store, chats } = memoryStore();
		const cache = open(store, options);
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

	it("keeps a copy before Grindr takes a chat away, not of his own deletes", async () => {
		const stored: boolean[] = [];
		const keepClosed = vi.fn((chat: CachedChat) => {
			stored.push(chats.has(chat.id));
			return Promise.resolve();
		});
		const { cache, chats } = await synced({ keepClosed });
		const takeAway = (...conversationIds: string[]) =>
			wsHandlers.get("chat.v1.conversation.delete")!({
				payload: { conversationIds },
			});
		markDeletedHere("b");
		takeAway("b", "c", "unknown");
		await vi.waitFor(() => expect(chats.has("c")).toBe(false));
		expect(cache.chat("b")).toBeUndefined();
		expect(keepClosed.mock.calls.map(([{ id }]) => id)).toEqual(["c"]);
		expect(stored).toEqual([true]);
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

describe("profile photos", () => {
	it("are saved with the chats, also when no other photos are", async () => {
		const { store, chats, media } = memoryStore();
		await open(store).sync();
		expect(media.kept.size).toBe(0);

		// Now for chats that were done before.
		faces = new Map([
			["a", "one"],
			["b", "two"],
		]);
		await open(store).sync();
		expect([...media.kept].sort()).toEqual(["face:one", "face:two"]);
		expect(chats.get("a")?.face).toBe("one");
	});

	it("make way for a new one, but outlive one that was taken down", async () => {
		faces = new Map([
			["a", "one"],
			["b", "two"],
		]);
		const { store, chats, media } = memoryStore();
		await open(store).sync();
		faces = new Map([["a", "three"]]);
		const cache = open(store);
		await cache.sync();
		expect([...media.kept].sort()).toEqual(["face:three", "face:two"]);
		expect(chats.get("b")).toMatchObject({ photo: null, face: "two" });
	});

	it("are tried again later when one could not be fetched", async () => {
		faces = new Map([["a", "one"]]);
		const { store, media } = memoryStore();
		media.refused.add("face:one");
		const cache = open(store);
		await cache.sync();
		expect(cache.phase).toBe("done");
		media.refused.clear();
		await cache.sync();
		expect([...media.kept]).toEqual(["face:one"]);
	});
});

describe("profiles", () => {
	const theo = { profileId: 2, displayName: "Theo", age: 30, medias: [] };

	it("are saved of chats that were done before, once each", async () => {
		const { store, chats } = memoryStore();
		await open(store).sync();
		// As an older version left them.
		for (const chat of chats.values()) delete chat.info;
		readProfile.mockResolvedValue(theo);

		const cache = open(store);
		const during: string[] = [];
		readProfile.mockImplementation(() => {
			during.push(`${cache.phase} ${cache.profiles}/${cache.found}`);
			return Promise.resolve(theo);
		});
		await cache.sync();
		expect(during[0]).toBe(`profiles 0/${server.size}`);
		expect(cache.phase).toBe("done");
		expect(cache.profiles).toBe(cache.found);
		expect(chats.get("a")?.info?.profile).toMatchObject({ age: 30 });

		readProfile.mockClear();
		await open(store).sync();
		expect(readProfile).not.toHaveBeenCalled();
	});

	it("keep what was saved when he is gone, and go on", async () => {
		readProfile.mockResolvedValue(theo);
		const { store, chats } = memoryStore();
		await open(store).sync();
		for (const chat of chats.values()) chat.info!.at = -1e12;
		readProfile.mockResolvedValue(null);
		await open(store).sync();
		expect(readProfile).toHaveBeenCalled();
		expect(chats.get("a")?.info?.profile).toMatchObject({ age: 30 });
	});

	it("use the photo of today when the chat names an old one", async () => {
		faces = new Map([["a", "old"]]);
		readProfile.mockResolvedValue({
			...{ ...theo, medias: [{ mediaHash: "new" }] },
		});
		const { store, media } = memoryStore();
		media.refused.add("face:old");
		await open(store).sync();
		expect([...media.kept]).toContain("face:new");
	});

	it("do not wait for ever for a photo that is gone", async () => {
		faces = new Map([["a", "gone"]]);
		const { store, media } = memoryStore();
		media.refused.add("face:gone");
		const cache = open(store);
		for (let sync = 0; sync < 3; sync++) await cache.sync();
		expect(cache.profiles).toBe(cache.found);
	});
});

describe("photos and videos", () => {
	const photo = { type: "photo", width: 3, height: 4 };

	it("are left alone unless they are wanted", async () => {
		photos = new Set(["a-2"]);
		const { store, media } = memoryStore();
		await open(store).sync();
		expect(media.kept.size).toBe(0);
	});

	it("are saved from chats that were cached before without them", async () => {
		photos = new Set(["a-2", "b-4"]);
		const { store, media } = memoryStore();
		await open(store).sync();

		const cache = open(store, { media: () => true });
		await cache.sync();
		expect([...media.kept].sort()).toEqual(["a-2", "b-4"]);
		expect(idsOf(cache, "a")).toEqual(everyId("a"));
		expect(
			cache.chat("a")?.messages.find(({ id }) => id === "a-2")?.media,
		).toEqual(photo);
		expect(cache.phase).toBe("done");

		vi.clearAllMocks();
		await open(store, { media: () => true }).sync();
		expect(getConversationMessages).not.toHaveBeenCalled();
	});

	it("are tried again when one could not be fetched, but not forever", async () => {
		photos = new Set(["a-2"]);
		const { store, media } = memoryStore();
		media.refused.add("a-2");
		const cache = open(store, { media: () => true });
		await cache.sync();
		expect(cache.phase).toBe("waiting");
		expect(cache.cached).toBe(2);
		await cache.sync();
		await cache.sync();
		expect(cache.phase).toBe("done");
		expect(idsOf(cache, "a")).toEqual(everyId("a"));
	});

	it("go when the message is unsent", async () => {
		photos = new Set(["b-2"]);
		const { store, media } = memoryStore();
		const cache = open(store, { media: () => true });
		await cache.sync();
		noteChatChange({
			type: "messageUnsent",
			conversationId: "b",
			messageId: "b-2",
		});
		expect(media.kept.size).toBe(0);
		const unsent = cache.chat("b")?.messages.find(({ id }) => id === "b-2");
		expect(unsent).toMatchObject({ text: null, unsent: true });
		expect(unsent?.media).toBeUndefined();
	});
});

describe("chats from a backup", () => {
	/** Caches everything on one device and takes the chats to another. */
	async function broughtFrom(options: { media: boolean }) {
		const old = memoryStore();
		await open(old.store, { media: () => options.media }).sync();
		const here = memoryStore();
		for (const [id, chat] of old.chats) {
			const media = chat.messages.flatMap((one) =>
				one.media ? [one.id] : [],
			);
			here.brought.set(id, { chat, media });
		}
		getConversationMessages.mockClear();
		readProfile.mockClear();
		return here;
	}

	it("fetches nothing that the backup has", async () => {
		photos = new Set(["a-3"]);
		const { store, media } = await broughtFrom({ media: true });
		const cache = open(store, { media: () => true });
		await cache.sync();
		expect(cache.phase).toBe("done");
		expect(idsOf(cache, "a")).toEqual(everyId("a"));
		expect(media.kept.has("a-3")).toBe(true);
		expect(getConversationMessages).not.toHaveBeenCalled();
		expect(readProfile).not.toHaveBeenCalled();
	});

	it("fetches only what came after it", async () => {
		const { store } = await broughtFrom({ media: false });
		server.get("a")!.count = 10;
		const cache = open(store);
		await cache.sync();
		expect(idsOf(cache, "a")).toEqual(everyId("a"));
		expect(getConversationMessages).toHaveBeenCalledTimes(1);
	});

	it("goes on from it when this device had begun by itself", async () => {
		const { store, brought } = await broughtFrom({ media: false });
		const kept = new Map(brought);
		brought.clear();
		server.get("a")!.count = 20;
		let pages = 0;
		const cache = open(store, { visible: () => pages < 2 });
		const answer = getConversationMessages.getMockImplementation()!;
		getConversationMessages.mockImplementation((asked: unknown) => {
			pages += 1;
			return answer(asked) as unknown;
		});
		await cache.sync();
		expect(cache.chat("a")?.complete).toBe(false);
		pages = Number.NEGATIVE_INFINITY;
		for (const [id, chat] of kept) brought.set(id, chat);
		await cache.during(() => Promise.resolve());
		await vi.waitFor(() => expect(cache.phase).toBe("done"));
		expect(idsOf(cache, "a")).toEqual(everyId("a"));
	});

	it("goes on with the chats a restore puts among its own", async () => {
		const { store, chats } = memoryStore();
		const kept: string[] = [];
		const cache = open(store, {
			keepRestored: ({ id }) => {
				kept.push(id);
				return Promise.resolve();
			},
		});
		const from = memoryStore();
		const other = open(from.store);
		await other.sync();
		getConversationMessages.mockClear();
		await cache.during(() => {
			for (const [id, chat] of from.chats)
				chats.set(id, { ...structuredClone(chat), restored: true });
			const gone = structuredClone(from.chats.get("a")!);
			chats.set("gone", {
				...{ ...gone, id: "gone", lastActivity: 1, restored: true },
				messages: gone.messages.map((one) => ({ ...one, at: 1 })),
			});
			return Promise.resolve();
		});
		await vi.waitFor(() => expect(cache.phase).toBe("done"));
		expect(idsOf(cache, "a")).toEqual(everyId("a"));
		expect(cache.chat("a")?.restored).toBeUndefined();
		expect(getConversationMessages).not.toHaveBeenCalled();
		// Grindr does not list it, so a copy stays with those to read.
		expect(kept).toEqual(["gone"]);
		expect(cache.chat("gone")).toBeUndefined();
	});

	it("reads a chat again when its photos did not come along", async () => {
		photos = new Set(["a-3"]);
		const { store, media, brought } = await broughtFrom({ media: true });
		brought.get("a")!.media = [];
		const cache = open(store, { media: () => true });
		await cache.sync();
		expect(media.kept.has("a-3")).toBe(true);
		expect(
			getConversationMessages.mock.calls.every(
				([{ conversationId }]) => conversationId === "a",
			),
		).toBe(true);
	});

	it("leaves the photos where only the words are cached", async () => {
		photos = new Set(["a-3"]);
		const { store, media } = await broughtFrom({ media: true });
		const cache = open(store);
		await cache.sync();
		expect(media.kept.size).toBe(0);
		expect(cache.chat("a")?.messages.some((one) => one.media)).toBe(false);
		expect(getConversationMessages).not.toHaveBeenCalled();
	});
});
