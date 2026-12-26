import { expect, it } from "vitest";

import { mergeSocials } from "./model";
import { accountLink, accountsIn, readHandle } from "./networks";

const found = (text: string) =>
	accountsIn(text).map(({ network, handle }) => `${network} ${handle}`);

it.each([
	["my insta is james.example", ["instagram james.example"]],
	["IG: @james_example", ["instagram james_example"]],
	[
		"telegram @james_example or snap: jamesex",
		["telegram james_example", "snapchat jamesex"],
	],
	[
		"https://www.instagram.com/james.example/?hl=en",
		["instagram james.example"],
	],
	["https://t.me/james_example", ["telegram james_example"]],
	["https://www.tiktok.com/@james.example", ["tiktok james.example"]],
	["https://x.com/jamesexample", ["x jamesexample"]],
])("finds the accounts in “%s”", (text, accounts) => {
	expect(found(text)).toEqual(accounts);
});

it.each([
	...["snap me later", "insta is down again", "I am big in the gym"],
	...["https://www.instagram.com/p/abc123", "do you have telegram?"],
	...["my insta is private", "sending pics on snap", "mail me at a@x.com"],
])("finds none in “%s”", (text) => {
	expect(found(text)).toEqual([]);
});

it("reads what he types, a name or a link", () => {
	const read = (
		network: Parameters<typeof readHandle>[0]["network"],
		typed: string,
	) => readHandle({ network, typed });
	expect(read("instagram", " @james.example ")).toBe("james.example");
	expect(read("facebook", "facebook.com/james.example")).toBe(
		"james.example",
	);
	expect(read("instagram", "two words")).toBeNull();
	expect(read("whatsapp", "+44 7700 900123")).toBe("+447700900123");
	expect(read("viber", "none")).toBeNull();
	expect(read("other", "BlueSky james")).toBe("BlueSky james");
});

it("knows where each one opens", () => {
	const link = accountLink;
	expect(link({ network: "whatsapp", handle: "+447700900123" })).toBe(
		"https://wa.me/447700900123",
	);
	expect(link({ network: "viber", handle: "+447700900123" })).toBe(
		"viber://chat?number=%2B447700900123",
	);
	expect(
		link({ network: "other", handle: "javascript:alert(1)" }),
	).toBeNull();
	expect(link({ network: "other", handle: "https://example.com/j" })).toBe(
		"https://example.com/j",
	);
});

it("keeps the later word about each person", () => {
	const given = (handle: string, at: number) => ({
		accounts: [{ network: "x" as const, handle }],
		...{ declined: [], name: null, photo: null, at },
	});
	const merged = mergeSocials(
		{ 1: given("old", 1), 2: given("ours", 9) },
		{ 1: given("new", 5), 2: given("theirs", 3) },
	);
	expect(merged[1]?.accounts[0]?.handle).toBe("new");
	expect(merged[2]?.accounts[0]?.handle).toBe("ours");
});
