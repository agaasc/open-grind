import { expect, it } from "vitest";

import {
	addToDevice,
	devicePhrases,
	mergePhrases,
	otherCopies,
	type Phrases,
} from "./model";

const one = (text: string | null, rank: number, at = 1) => ({ text, rank, at });
const phrases: Phrases = {
	device: { a: one("Hi", 0), b: one(null, 1), c: one("Host?", 2) },
	copies: {
		"1": { name: "Me", phrases: [{ id: "x", text: "Mine" }], at: 9 },
		"2": { name: "Old", phrases: [{ id: "y", text: "Hi" }], at: 3 },
		"3": { name: "Bare", phrases: [], at: 4 },
	},
};
const texts = (of: Phrases) => devicePhrases(of).map(({ text }) => text);

it("imports what is not there yet, at the end", () => {
	let id = 0;
	const result = addToDevice({
		...{ phrases, texts: ["Hi", "New", "New"], now: 5 },
		newId: () => `n${id++}`,
	});
	expect(result.added).toBe(1);
	expect(texts(result.phrases)).toEqual(["Hi", "Host?", "New"]);
	expect(result.phrases.copies).toBe(phrases.copies);
});

it("offers the other accounts that have any", () => {
	expect(otherCopies(phrases, 1).map(({ name }) => name)).toEqual(["Old"]);
});

it("joins two devices one by one, deleted ones too", () => {
	const theirs: Phrases = {
		device: { a: one(null, 0, 5), c: one("Old", 2, 0), d: one("Yo", 3) },
		copies: { "2": { name: "Old", phrases: [], at: 1 } },
	};
	const merged = mergePhrases(phrases, theirs);
	expect(texts(merged)).toEqual(["Host?", "Yo"]);
	expect(merged.copies["2"]?.phrases).toHaveLength(1);
	expect(mergePhrases(theirs, phrases)).toEqual(merged);
});
