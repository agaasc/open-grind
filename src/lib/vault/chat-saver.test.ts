import { describe, expect, it, vi } from "vitest";

import type { ApiResponseMessage } from "#lib/model/messaging/messages.ts";
import {
	albumsOf,
	ChatSaver,
	chatsToSave,
	KINDS,
	mediaOf,
	type SaveKind,
} from "./chat-saver.svelte";
import type { VaultGroup, VaultSource } from "./model";

const OURS = 1;
const HIS = 2;
const message = (
	id: number,
	type: string,
	{ from = HIS, body = {} }: { from?: number; body?: object } = {},
) =>
	({
		...{ messageId: String(id), type, senderId: from, timestamp: id },
		...{ unsent: false, reactions: [] },
		body: { url: `https://x/${id}`, width: 1, height: 1, ...body },
	}) as unknown as ApiResponseMessage;
const unlimited = { maxViews: null, viewsRemaining: undefined };
const album = (id: number, albumId: number, expirationType: string | null) =>
	message(id, "Album", {
		body: {
			...{ albumId, ownerProfileId: HIS, isViewable: true },
			...{ expirationType, expiresAt: null },
		},
	});

const thread = [
	message(8, "Text"),
	message(7, "ExpiringImage"),
	message(6, "Video", { body: { maxViews: 1, viewsRemaining: 1 } }),
	message(5, "Video", { body: unlimited }),
	message(4, "Image", { from: OURS }),
	message(3, "Image"),
	message(2, "Image"),
];
const shared = (albumId: number, expirationType: string | null) => ({
	...{ albumId, expirationType, albumViewable: true },
});

describe("what a chat has to save", () => {
	it("is only what he sent, and nothing with a view limit", () => {
		const { photos, videos } = mediaOf({
			...{ messages: thread, profileId: HIS },
		});
		expect(photos.sources.map(({ origin }) => origin)).toEqual(["2", "3"]);
		expect(photos.limited).toBe(1);
		expect(videos.sources.map(({ origin }) => origin)).toEqual(["5"]);
		expect(videos.limited).toBe(1);
	});

	it("leaves out albums with a limit, or without a word about it", () => {
		const albums = [
			...[shared(10, "INDEFINITE"), shared(11, "ONCE")],
			...[shared(12, "ONE_DAY"), shared(13, null), shared(14, null)],
			{ ...shared(15, "INDEFINITE"), albumViewable: false },
		];
		expect(
			albumsOf({
				albums: albums as never,
				messages: [album(1, 13, "INDEFINITE"), album(2, 14, "ONCE")],
				chat: { profileId: HIS, name: null },
			}),
		).toEqual({ free: [10, 13], limited: 3 });
	});

	it("takes the chats with something without words from others", () => {
		const chat = (
			id: string,
			more: object = {},
			profileId: number | null = 1,
		) => ({
			...{ kind: "chat" as const, id, name: id, profileId, photo: null },
			...{ lastActivity: Number(id), headAt: 1, syncedTo: 1 },
			...{ olderKey: null, complete: true },
			messages: [{ id: "m", at: 1, mine: false, text: null, ...more }],
		});
		expect(
			chatsToSave([
				...[chat("1"), chat("2", { text: "hi" })],
				...[chat("3", { reaction: true }), chat("4", { mine: true })],
				...[chat("5", {}, null), chat("6")],
			]).map(({ conversationId }) => conversationId),
		).toEqual(["6", "1"]);
	});
});

describe("saving from chats", () => {
	const chat = (id: string) => ({
		...{ conversationId: id, profileId: HIS, name: "Max" },
		...{ photo: null, lastActivity: 0 },
	});
	const everything = new Set<SaveKind>(KINDS);
	const setUp = () => {
		const kept: [VaultGroup, readonly VaultSource[]][] = [];
		const vault = {
			unlock: vi.fn(() => Promise.resolve()),
			keep: vi.fn(
				(group: VaultGroup, sources: readonly VaultSource[]) => {
					kept.push([group, sources]);
					return Promise.resolve({
						...{ saved: sources.length, failed: 0 },
					});
				},
			),
		};
		const messages = vi.fn(
			({
				conversationId,
				pageKey,
			}: {
				conversationId: string;
				pageKey?: string;
			}) => {
				if (conversationId === "gone")
					return Promise.reject(new Error("gone"));
				const page =
					pageKey === undefined
						? thread.slice(0, 4)
						: pageKey === "5"
							? thread.slice(4)
							: [];
				return Promise.resolve({ messages: page } as never);
			},
		);
		const albums = vi.fn(() =>
			Promise.resolve([
				...[shared(10, "INDEFINITE"), shared(11, "ONCE")],
			] as never),
		);
		const content = vi.fn(() =>
			Promise.resolve({
				albumName: "Trip",
				content: [
					{
						...{ contentId: 77, url: "https://x/77" },
						...{ contentType: "image/jpeg", processing: false },
					},
				],
			} as never),
		);
		const saver = new ChatSaver({
			...{ vault, messages, albums, content },
			wait: () => Promise.resolve(),
		});
		return { kept, vault, messages, albums, content, saver };
	};

	it("saves photos, videos and albums, and counts each", async () => {
		const { kept, content, saver } = setUp();
		await saver.run({ chats: [chat("a")], kinds: everything });
		expect(saver.result).toEqual({
			...{ photos: 2, videos: 1, albums: 1, limited: 3 },
			...{ failed: 0, unread: 0, stopped: false },
		});
		expect(kept.map(([{ id }]) => id)).toEqual([
			...["chat-2", "chat-2", "received-10"],
		]);
		expect(content).toHaveBeenCalledExactlyOnceWith(10);
		expect(saver.running).toBe(false);
	});

	it("takes only what was chosen", async () => {
		const { albums, saver } = setUp();
		await saver.run({
			chats: [chat("a")],
			kinds: new Set<SaveKind>(["videos"]),
		});
		expect(saver.result).toMatchObject({ photos: 0, videos: 1, albums: 0 });
		expect(albums).not.toHaveBeenCalled();
	});

	it("goes on after a chat that can not be read", async () => {
		vi.spyOn(console, "error").mockImplementation(() => undefined);
		const { saver } = setUp();
		await saver.run({
			...{ chats: [chat("gone"), chat("a")], kinds: everything },
		});
		expect(saver.result).toMatchObject({ photos: 2, unread: 1 });
	});

	it("loads nothing without Face ID, and stops when asked", async () => {
		const { saver, vault, messages } = setUp();
		vault.unlock.mockRejectedValueOnce(new Error("no"));
		const job = { chats: [chat("a"), chat("b")], kinds: everything };
		await expect(saver.run(job)).rejects.toThrow("no");
		expect(messages).not.toHaveBeenCalled();
		expect(saver.running).toBe(false);
		vault.keep.mockImplementationOnce(() => {
			saver.stop();
			return Promise.resolve({ saved: 1, failed: 0 });
		});
		await saver.run(job);
		expect(saver.result).toMatchObject({ photos: 1, stopped: true });
		expect(saver.at).toBe(1);
	});
});
