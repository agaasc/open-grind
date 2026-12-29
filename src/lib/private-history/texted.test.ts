import { expect, it, vi } from "vitest";

const chats = vi.hoisted(() => ({ all: [] as unknown[] }));
vi.mock("#lib/chat-cache/chat-cache.svelte.ts", () => ({
	chatCache: () => ({ chats: chats.all }),
}));

const old = vi.hoisted(() => ({
	accounts: [] as { chats: unknown[] }[],
	load: vi.fn(() => Promise.resolve()),
}));
vi.mock("#lib/old-chats/old-chats.svelte.ts", () => ({ oldChats: old }));

import { repliesByProfile, textedProfiles } from "./texted.svelte";

const chat = (profileId: number, ...messages: object[]) => ({
	profileId,
	messages,
});
const mine = { mine: true };
const his = { mine: false };

it("knows who wrote back, and that a reaction is no answer", () => {
	chats.all = [
		chat(1, mine, his),
		chat(2, mine),
		chat(3, his),
		chat(4, mine, { ...his, reaction: true }),
	];
	expect([...repliesByProfile()]).toEqual([
		[1, true],
		[2, false],
		[4, false],
	]);
});

it("counts the chats with him from other accounts too", () => {
	chats.all = [chat(1, mine), chat(2, his), chat(3, mine)];
	old.accounts = [
		{ chats: [chat(1, his), chat(4, mine, his)] },
		{ chats: [chat(2, mine), chat(5, mine), chat(6, his)] },
	];
	expect([...textedProfiles()].sort()).toEqual([1, 2, 3, 4, 5, 6]);
	expect(Object.fromEntries(repliesByProfile())).toEqual({
		...{ 1: true, 2: true, 3: false, 4: true, 5: false },
	});
	expect(old.load).toHaveBeenCalled();
	// Deleted here, so they count no longer.
	old.accounts = [];
	expect([...textedProfiles()]).toEqual([1, 2, 3]);
});
