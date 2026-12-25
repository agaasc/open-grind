import { describe, expect, it } from "vitest";

import { matchText, searchNeedle, snippet } from "./match";

const find = (text: string, query: string) =>
	matchText(text, searchNeedle(query)!);

describe("searchNeedle", () => {
	it("needs two characters", () => {
		expect(searchNeedle("")).toBeNull();
		expect(searchNeedle(" a ")).toBeNull();
		expect(searchNeedle("ab")).toBe("ab");
	});
});

describe("matchText", () => {
	it("ignores capitals and accents, and returns the original text", () => {
		expect(find("Hi José!", "jose")).toEqual({
			before: "Hi ",
			hit: "José",
			after: "!",
		});
		expect(find("Hi Jose!", "JOSÉ")?.hit).toBe("Jose");
	});

	it("finds Greek with and without accents and final sigma", () => {
		expect(find("Καφές στις 5;", "καφεσ")?.hit).toBe("Καφές");
		expect(find("ΝΙΚΟΣ", "Νίκος")?.hit).toBe("ΝΙΚΟΣ");
	});

	it("keeps a separately typed accent with its letter", () => {
		expect(find("cafe\u0301 now", "cafe")).toEqual({
			before: "",
			hit: "cafe\u0301",
			after: " now",
		});
	});

	it("is not thrown off by emoji or letters that grow when lowered", () => {
		expect(find("👋🏽 İyi coffee", "coffee")?.hit).toBe("coffee");
	});

	it("finds nothing where there is nothing", () => {
		expect(find("tea", "coffee")).toBeNull();
	});
});

describe("snippet", () => {
	it("cuts a long lead at a word", () => {
		const cut = snippet(find(`${"word ".repeat(30)}coffee now`, "coffee")!);
		expect(cut.before).toMatch(/^…word/);
		expect(cut.before.length).toBeLessThan(40);
		expect(cut.hit).toBe("coffee");
	});
});
