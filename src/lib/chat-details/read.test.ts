import { describe, expect, it } from "vitest";

import { readChat, saysNo } from "./read";

const his = (text: string) => ({ mine: false, text });
const mine = (text: string) => ({ mine: true, text });
const found = (...chat: { mine: boolean; text: string }[]) =>
	readChat(chat).map(({ what, value }) => `${what} ${value}`);

describe("what someone says of himself", () => {
	it.each([
		["I'm a top", "role Top"],
		["Vers, more bottom lately", "role Vers Bottom"],
		["είμαι παθητικός", "role Bottom"],
		["jag är passiv", "role Bottom"],
		["only safe", "safe Condoms"],
		["μόνο με προφυλακτικό", "safe Condoms"],
		["I'm married", "relation Married"],
		["I live alone", "meet My place"],
	])("finds it in %s", (text, expected) => {
		expect(found(his(text))).toContain(expected);
	});

	it("takes a short answer together with the question", () => {
		expect(found(mine("Top or bottom?"), his("Bottom"))).toEqual([
			"role Bottom",
		]);
		expect(found(mine("Do you host?"), his("Yes"))).toEqual([
			"meet My place",
		]);
		expect(found(his("Yes"))).toEqual([]);
	});

	it("finds several tags, and those he does not like", () => {
		expect(
			found(mine("What are you into?"), his("Feet, pits and kissing")),
		).toEqual(["tag feet", "tag pits", "tag kissing"]);
		expect(found(mine("Into feet?"), his("no"))).toContain("not feet");
	});

	it.each([
		"Are you a top?",
		"I'm looking for a top",
		"you are a bottom",
		"the top of the hill is nice",
		"see you at 8",
	])("finds nothing about him in %s", (text) => {
		expect(found(his(text))).toEqual([]);
	});

	it("does not read what we say", () => {
		expect(found(mine("I'm a top"))).toEqual([]);
	});
});

describe("a polite no", () => {
	it.each([
		"Sorry, you're not my type",
		"not interested sorry",
		"δεν είσαι ο τύπος μου",
	])("knows %s", (text) => {
		expect(saysNo(text)).toBe(true);
	});

	it.each(["not today", "are you not interested?", "that's not my car"])(
		"leaves %s alone",
		(text) => {
			expect(saysNo(text)).toBe(false);
		},
	);
});
