import { beforeEach, describe, expect, it, vi } from "vitest";

import type { CachedChat } from "#lib/chat-cache/model.ts";
import type { ApiResponseMessage } from "#lib/model/messaging/messages.ts";
import type { ChatToSave } from "./chat-saver.svelte";
import { ImportAll, type Room } from "./import-all.svelte";
import { needsReading, USUAL_BYTES } from "./import-plan";
import type { VaultGroup, VaultSource } from "./model";

const [US, MAX, TOM] = [1, 2, 3];
const MB = 1_000_000;

const chat = (
	profileId: number,
	messages: object[],
	more: object = {},
): CachedChat =>
	({
		...{ kind: "chat", id: `1:${profileId}`, name: `N${profileId}` },
		...{ profileId, photo: null, lastActivity: 1, complete: true },
		media: { done: true, missed: 0, tries: 0 },
		messages: messages.map((one, index) => ({
			...{ id: `${profileId}-${index}`, at: 9 - index, mine: false },
			...{ text: null, ...one },
		})),
		...more,
	}) as unknown as CachedChat;
const saved = (type: string) => ({ media: { type, width: 1, height: 1 } });
const message = (messageId: string, type: string, senderId = MAX) =>
	({
		...{ messageId, type, senderId, timestamp: 1, unsent: false },
		body: {
			...{ url: `https://x/${messageId}`, width: 1, height: 1 },
			...{ maxViews: null },
		},
	}) as unknown as ApiResponseMessage;
const shared = (albumId: number, expirationType: string | null) => ({
	...{ albumId, expirationType, albumViewable: true },
	contentCount: { imageCount: 2, videoCount: 1 },
});

let held: Map<string, Set<string>>;
let kept: VaultSource[];
let refused: Set<string>;
let sizes: Record<string, number>;

const known = {
	load: () => Promise.resolve(),
	has: (group: string, origin?: string) =>
		held.get(group)?.has(origin ?? "") ?? false,
	count: (group: string) => held.get(group)?.size ?? 0,
};
const vault = {
	...{ open: true, busy: false, progress: null, items: [] },
	unlock: vi.fn(() => Promise.resolve()),
	keep: vi.fn((group: VaultGroup, sources: readonly VaultSource[]) => {
		const result = { saved: 0, failed: 0, bytes: 0 };
		for (const source of sources) {
			if (refused.has(source.url)) {
				result.failed += 1;
				continue;
			}
			kept.push(source);
			const origins = held.get(group.id) ?? new Set();
			held.set(group.id, origins.add(source.origin));
			result.saved += 1;
			result.bytes += 10;
		}
		return Promise.resolve(result);
	}),
};
const room = vi.fn(
	(items: { message: string }[]): Promise<Room> =>
		Promise.resolve({
			sizes: items.map(({ message: id }) => sizes[id] ?? 0),
			free: 5 * MB,
		}),
);
const api = {
	messages: vi.fn(),
	message: vi.fn(),
	albums: vi.fn(),
	feed: vi.fn(),
	content: vi.fn(),
};
const start = () =>
	new ImportAll({
		...{ vault, known, room, api },
		wait: () => Promise.resolve(),
	});
const planOf = (all: ImportAll) => {
	if (all.phase.name !== "ready") throw new Error(all.phase.name);
	return all.phase.plan;
};
const nobody = { old: [] as ChatToSave[], account: US };

beforeEach(() => {
	vi.clearAllMocks();
	held = new Map();
	kept = [];
	refused = new Set();
	sizes = {};
	Object.assign(vault, { open: true });
	api.feed.mockResolvedValue([]);
	api.messages.mockResolvedValue({ messages: [] });
});

it("reads a chat only when the cache can not tell", () => {
	const undone = { media: undefined };
	expect(needsReading(chat(MAX, [{}]))).toBe(false);
	expect(needsReading(chat(MAX, [{}], undone))).toBe(true);
	expect(needsReading(chat(MAX, [{ text: "hi" }], undone))).toBe(false);
	expect(needsReading(chat(MAX, [], { complete: false }))).toBe(true);
	expect(
		needsReading(chat(MAX, [], { complete: false, restored: true })),
	).toBe(false);
});

describe("counting", () => {
	it("measures what is here, judges the rest by it, and saves nothing", async () => {
		sizes = { "2-0": 2 * MB, "2-1": 30 * MB, o1: 4 * MB };
		held.set("chat-2", new Set(["2-4"]));
		api.messages
			.mockResolvedValueOnce({
				messages: [
					message("t1", "Image", TOM),
					message("t2", "ExpiringImage", TOM),
				],
			})
			.mockResolvedValue({ messages: [] });
		const all = start();
		await all.count({
			chats: [
				chat(MAX, [
					...[saved("photo"), saved("video"), saved("audio")],
					...[{ ...saved("photo"), mine: true }, saved("photo")],
				]),
				chat(TOM, [{}], { media: undefined }),
			],
			account: US,
			old: [
				{
					...{ conversationId: "42:2", profileId: MAX, name: "Max" },
					...{ photo: null, lastActivity: 1 },
					old: {
						...{ account: "Old", face: null },
						sources: ["o1", "gone"].map((origin) => ({
							...{ origin, url: "", video: false },
							saved: { account: 42, message: origin },
						})),
					},
				},
			],
		});
		expect(planOf(all)).toMatchObject({
			...{ photos: 3, videos: 1, limited: 1, unread: 0 },
			...{ bytesHere: 36 * MB, bytesToLoad: 3 * MB, free: 5 * MB },
		});
		expect(vault.keep).not.toHaveBeenCalled();
		all.dismiss();
		expect(all.phase.name).toBe("idle");
	});

	it("asks only those who share albums, and leaves out the limited", async () => {
		api.feed.mockResolvedValue([
			{ ownerProfileId: MAX, profile: { name: "Max" } },
			{ ownerProfileId: MAX, profile: { name: "Max" } },
		]);
		api.albums.mockResolvedValue([
			shared(10, "INDEFINITE"),
			shared(11, "ONCE"),
			shared(12, "INDEFINITE"),
		]);
		held.set("received-12", new Set(["a", "b", "c"]));
		const all = start();
		await all.count({ ...nobody, chats: [chat(TOM, [])] });
		expect(api.albums).toHaveBeenCalledExactlyOnceWith(MAX);
		const plan = planOf(all);
		expect(plan.albums).toEqual([
			{
				...{ albumId: 10, profileId: MAX, person: "Max" },
				...{ photos: 2, videos: 1 },
			},
		]);
		expect(plan).toMatchObject({ limited: 1, photos: 2, videos: 1 });
		expect(plan.bytesToLoad).toBe(
			2 * USUAL_BYTES.photo + USUAL_BYTES.video,
		);
	});

	it("goes on without Grindr, and stops when asked", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		sizes = { "2-0": MB };
		api.feed.mockRejectedValue(new Error("offline"));
		const all = start();
		const chats = [chat(MAX, [saved("photo")])];
		await all.count({ ...nobody, chats });
		expect(planOf(all)).toMatchObject({ photos: 1, unread: 1 });
		all.dismiss();
		const counting = all.count({ ...nobody, chats });
		all.stop();
		await counting;
		expect(all.phase.name).toBe("idle");
	});
});

describe("importing", () => {
	it("saves photos, videos and albums after a yes", async () => {
		sizes = { "2-0": MB, "2-1": MB };
		api.feed.mockResolvedValue([{ ownerProfileId: MAX, profile: null }]);
		api.albums.mockResolvedValue([shared(10, "INDEFINITE")]);
		api.content.mockResolvedValue({
			albumName: "Trip",
			content: [71, 72].map((contentId) => ({
				...{ contentId, url: `https://x/${contentId}` },
				...{ contentType: "image/jpeg", processing: false },
			})),
		});
		const all = start();
		const chats = [chat(MAX, [saved("photo"), saved("video")])];
		await all.count({ ...nobody, chats });
		const result = await all.save();
		expect(result).toEqual({
			...{ photos: 1, videos: 1, albums: 1, limited: 0 },
			...{ failed: 0, unread: 0, stopped: false },
		});
		expect(kept.map(({ origin }) => origin)).toEqual([
			...["2-1", "2-0", "71", "72"],
		]);
		expect([all.done, all.bytes]).toEqual([5, 40]);
		expect(all.phase.name).toBe("idle");
		// Now there is nothing left.
		api.albums.mockResolvedValue([]);
		await all.count({ ...nobody, chats });
		expect(planOf(all)).toMatchObject({ photos: 0, videos: 0 });
	});

	it("asks for a new link when one has run out", async () => {
		api.messages
			.mockResolvedValueOnce({
				messages: [message("m1", "Image"), message("m2", "Image")],
			})
			.mockResolvedValue({ messages: [] });
		refused = new Set(["https://x/m1", "https://x/m2"]);
		api.message.mockImplementation(({ messageId }) => {
			const one = message(messageId as string, "Image");
			if (messageId === "m1")
				Object.assign(one.body as object, { url: "https://x/new" });
			return Promise.resolve({ message: one });
		});
		const all = start();
		await all.count({
			...nobody,
			chats: [chat(MAX, [{}], { media: undefined })],
		});
		expect(await all.save()).toMatchObject({ photos: 1, failed: 1 });
		expect(kept.map(({ url }) => url)).toEqual(["https://x/new"]);
	});

	it("ends when the vault is locked, and keeps the question after a no", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		sizes = { "2-0": MB };
		const all = start();
		await all.count({
			...nobody,
			chats: [chat(MAX, [saved("photo")])],
		});
		vault.unlock.mockRejectedValueOnce(new Error("no"));
		await expect(all.save()).rejects.toThrow("no");
		expect(all.phase.name).toBe("ready");
		vault.keep.mockRejectedValueOnce(new Error("locked"));
		expect(await all.save()).toMatchObject({ photos: 0, stopped: true });
	});
});
