import { beforeEach, describe, expect, it, vi } from "vitest";

import type { CachedChat } from "#lib/chat-cache/model.ts";

const OUR_ID = 1;
const mocks = vi.hoisted(() => {
	class BlockedProfileError extends Error {
		blockedByUs = false;
	}
	return {
		BlockedProfileError,
		getProfiles: vi.fn(),
		refreshProfile: vi.fn(),
		getBlockedUsers: vi.fn(),
		cached: [] as unknown[],
		kept: [] as { id: string }[],
		take: vi.fn(),
		forget: vi.fn(),
		saved: new Map<number, unknown>(),
	};
});
vi.mock("#lib/api/users/profiles.ts", () => ({
	BlockedProfileError: mocks.BlockedProfileError,
	getProfiles: mocks.getProfiles,
	refreshProfile: mocks.refreshProfile,
	isUnviewableProfileError: (error: unknown) =>
		error instanceof mocks.BlockedProfileError,
}));
vi.mock("#lib/api/browse/blocks.ts", () => ({
	getBlockedUsers: mocks.getBlockedUsers,
}));
vi.mock("#lib/api/current-session.ts", () => ({
	signedInProfileIdSnapshot: () => OUR_ID,
}));
vi.mock("#lib/chat-cache/chat-cache.svelte.ts", () => ({
	chatCache: () => ({ chats: mocks.cached }),
}));
vi.mock("#lib/saved-profiles/saved-profiles.svelte.ts", () => ({
	savedProfiles: { of: (id: number) => mocks.saved.get(id) ?? null },
}));
vi.mock("#lib/old-chats/old-chats.svelte.ts", () => ({
	oldChats: {
		load: () => Promise.resolve(),
		account: () => ({ chats: mocks.kept }),
		take: mocks.take,
		forget: mocks.forget,
	},
}));

const { BlockedChats } = await import("./blocked-chats.svelte");
const { keepClosedChat } = await import("./keep-closed");

const chat = (profileId: number, at = profileId) =>
	({
		...{ kind: "chat", id: `c${profileId}`, name: "Someone", profileId },
		...{
			photo: null,
			messages: [{ id: "m", at, mine: false, text: "hi" }],
		},
	}) as CachedChat;
const shown = (ids: number[]) =>
	ids.map((profileId) => ({ profileId, displayName: "A", medias: [] }));
const ids = (chats: CachedChat[]) => chats.map(({ profileId }) => profileId);

beforeEach(() => {
	vi.useFakeTimers();
	vi.clearAllMocks();
	mocks.saved.clear();
	mocks.kept = [];
	mocks.cached = [chat(10), chat(11), chat(12), chat(13)];
	mocks.take.mockImplementation(({ chat: id }: { chat: string }) => {
		mocks.kept.push(
			mocks.cached.find(
				(one) => (one as CachedChat).id === id,
			) as CachedChat,
		);
		return Promise.resolve(1);
	});
	mocks.getBlockedUsers.mockResolvedValue([{ profileId: 10 }]);
});

describe("chats with blocked people", () => {
	it("tells who blocked whom, and keeps a copy of those chats only", async () => {
		// 13 is a stand-in without anything, 12 is not even in the answer.
		mocks.getProfiles.mockResolvedValue([
			...shown([11]),
			{ profileId: 13, displayName: "3", medias: [] },
		]);
		mocks.refreshProfile.mockImplementation((id: number) =>
			id === 12
				? Promise.reject(new mocks.BlockedProfileError())
				: Promise.resolve({}),
		);
		const chats = new BlockedChats();
		const checked = chats.check(OUR_ID);
		await vi.runAllTimersAsync();
		await checked;
		expect(mocks.getProfiles).toHaveBeenCalledWith([11, 12, 13]);
		expect(mocks.refreshProfile.mock.calls.flat()).toEqual([12, 13]);
		expect(ids(chats.list("us", OUR_ID))).toEqual([10]);
		expect(ids(chats.list("them", OUR_ID))).toEqual([12]);
		expect(mocks.kept.map(({ id }) => id)).toEqual(["c10", "c12"]);
		expect(chats.checking).toBe(false);
	});

	it("lists a kept chat after Grindr took it away", () => {
		mocks.kept = [chat(20)];
		mocks.cached = [];
		mocks.saved.set(20, { blockedAt: null, gone: { blocked: true } });
		expect(ids(new BlockedChats().list("them", OUR_ID))).toEqual([20]);
	});
});

describe("a chat that Grindr took away", () => {
	it("stays when he blocked us", async () => {
		mocks.refreshProfile.mockRejectedValue(new mocks.BlockedProfileError());
		await keepClosedChat({ ourProfileId: OUR_ID, chat: chat(12) });
		await vi.runAllTimersAsync();
		expect(mocks.kept).toHaveLength(1);
		expect(mocks.forget).not.toHaveBeenCalled();
	});

	it("goes when it was only deleted on another device", async () => {
		mocks.refreshProfile.mockResolvedValue({});
		await keepClosedChat({ ourProfileId: OUR_ID, chat: chat(12) });
		await vi.runAllTimersAsync();
		expect(mocks.forget).toHaveBeenCalledWith(OUR_ID, "c12");
	});
});
