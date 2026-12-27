import { expect, it, vi } from "vitest";

const chats = vi.hoisted(() => ({ all: [] as unknown[] }));
vi.mock("#lib/chat-cache/chat-cache.svelte.ts", () => ({
	chatCache: () => ({ chats: chats.all }),
}));

import { repliesByProfile } from "./texted.svelte";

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
