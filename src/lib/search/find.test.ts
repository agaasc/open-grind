import { describe, expect, it } from "vitest";

import type { CachedChat } from "#lib/chat-cache/model.ts";
import { findChats, findChatsIn, findMessages, findPeople } from "./find";

function chat(id: string, texts: (string | null)[]): CachedChat {
	return {
		kind: "chat",
		id,
		name: id,
		profileId: 1,
		photo: null,
		lastActivity: 0,
		messages: texts.map((text, i) => ({
			id: `${id}-${i}`,
			at: 100 - i,
			mine: false,
			text,
		})),
		headAt: null,
		syncedTo: 0,
		olderKey: null,
		complete: true,
	};
}

describe("findMessages", () => {
	it("searches every chat, newest first, and counts past the limit", () => {
		const chats = [
			chat("a", ["tea", "Coffee?", null]),
			chat("b", ["coffee", "more coffee"]),
		];
		const { hits, total } = findMessages({
			chats,
			needle: "coffee",
			limit: 2,
		});

		expect(total).toBe(3);
		expect(hits.map(({ message }) => message.id)).toEqual(["b-0", "a-1"]);
	});
});

describe("findChats", () => {
	it("puts a match in the name before one in the last message", () => {
		const row = { photo: null };
		const hits = findChats({
			chats: [
				{ ...row, id: "1", name: "Theo", at: 9, preview: "ask Niko" },
				{ ...row, id: "2", name: "Nikos", at: 1, preview: null },
				{ ...row, id: "3", name: "Marco", at: 5, preview: "hi" },
			],
			needle: "niko",
		});

		expect(hits.map(({ id }) => id)).toEqual(["2", "1"]);
	});
});

describe("findChatsIn", () => {
	const day = (date: number) => new Date(2026, 10, date, 12).getTime();
	const on = (id: string, messages: [number, string | null][]) => ({
		...chat(id, []),
		messages: messages.map(([date, text], i) => ({
			...{ id: `${id}-${i}`, at: day(date), mine: false, text },
		})),
	});
	const chats = [
		on("Theo", [
			[14, "later"],
			[11, "coffee?"],
			[10, "hi"],
		]),
		on("Nikos", [[12, null]]),
		on("Marco", [
			[13, "coffee"],
			[9, "coffee"],
		]),
	];
	const period = { from: "2026-11-10", to: "2026-11-12" };
	const found = (needle: string | null) =>
		findChatsIn({ chats, needle, period });

	it("has every chat with a message in the period, without any word", () => {
		expect(found(null).map(({ id, preview }) => [id, preview])).toEqual([
			["Nikos", null],
			["Theo", "coffee?"],
		]);
	});

	it("looks for a word only in the period, and in the names", () => {
		expect(found("coffee").map(({ id }) => id)).toEqual(["Theo"]);
		expect(found("hi")[0]?.preview).toBe("hi");
		expect(found("nik").map(({ id }) => id)).toEqual(["Nikos"]);
		expect(found("later")).toEqual([]);
	});
});

describe("findPeople", () => {
	it("finds names and About Me texts, the nearest first", () => {
		const person = { photo: null, age: null };
		const hits = findPeople({
			people: [
				{ ...person, id: 1, name: "Al", distance: 9, about: "coffee" },
				{ ...person, id: 2, name: "Bo", distance: 3, about: "Coffee!" },
				{ ...person, id: 3, name: "Cy", distance: 1, about: null },
			],
			needle: "coffee",
		});

		expect(hits.map(({ id }) => id)).toEqual([2, 1]);
	});
});
