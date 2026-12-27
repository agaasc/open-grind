import { expect, it } from "vitest";

import type { CachedChat } from "#lib/chat-cache/model.ts";
import type { Conversation } from "#lib/model/messaging/conversations.ts";
import { byPosition } from "./by-position";

const listed = (id: number, at: number, pinned = false) =>
	({
		data: {
			...{ conversationId: `1:${id}`, pinned },
			...{ participants: [{ profileId: id }], lastActivityTimestamp: at },
		},
	}) as unknown as Conversation;
const cached = (profileId: number, lastActivity: number) =>
	({
		...{ id: `1:${profileId}`, profileId, lastActivity },
		...{ name: "A", photo: null, messages: [{ text: "hey" }] },
	}) as unknown as CachedChat;

const positions: Record<number, number> = { 2: 1, 3: 2, 4: 1 };
const run = (chats: CachedChat[]) =>
	byPosition({
		entries: [listed(9, 5, true), listed(3, 40), listed(5, 20)],
		...{ wanted: [1], chats },
		positionOf: (id) => positions[id] ?? null,
	}).map(({ data }) => data.participants[0]?.profileId);

it("adds those we know, and leaves out those we know better", () => {
	expect(run([cached(2, 30), cached(3, 40), cached(4, 10)])).toEqual([
		9, 2, 5, 4,
	]);
});

it("only leaves out when nothing may be added", () => {
	expect(run([])).toEqual([9, 5]);
});
