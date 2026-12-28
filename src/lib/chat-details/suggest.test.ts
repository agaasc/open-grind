import { describe, expect, it } from "vitest";

import { changesFrom, suggestionsFrom, type Told } from "./suggest";
import { tellingOf } from "./tell";

const NOW = 1_800_000_000_000;
const tags = new Set(["feet", "pits", "bb", "condomsonly"]);
const told = (what: Told["what"], value: string, when = NOW - 1000): Told => ({
	...{ what, value, when },
	said: "…",
	question: null,
});
const none = { given: {}, at: {} };
const ids = (
	list: Told[],
	more: Partial<Parameters<typeof suggestionsFrom>[0]> = {},
) =>
	suggestionsFrom({
		...{ told: list, theirs: null, ours: none, tags, now: NOW },
		...more,
	}).map(({ id }) => id);

describe("what to offer", () => {
	it("offers his last word, and only tags that Grindr has", () => {
		expect(
			ids([
				told("tag", "poppers"),
				told("tag", "feet"),
				told("role", "Top"),
				told("role", "Vers Top"),
			]),
		).toEqual(["sexualPosition:5", "profileTags:feet"]);
	});

	it("leaves what he took back, or changed his mind about", () => {
		expect(
			ids([
				told("tag", "feet"),
				told("not", "feet"),
				told("safe", "Bareback"),
				told("safe", "Condoms"),
			]),
		).toEqual(["profileTags:condomsonly"]);
	});

	it("does not offer what his profile says itself", () => {
		expect(
			ids(
				[told("role", "Top"), told("tag", "feet"), told("tag", "pits")],
				{
					theirs: { sexualPosition: 2, profileTags: ["feet"] },
				},
			),
		).toEqual(["profileTags:pits"]);
	});

	it("asks again only for a later word than ours", () => {
		const ours = {
			given: { sexualPosition: 4 },
			at: { sexualPosition: 5 },
		};
		const of = (when: number) =>
			suggestionsFrom({
				told: [told("role", "Bottom", when)],
				...{ theirs: null, ours, tags, now: NOW },
			});
		expect(of(4)).toEqual([]);
		expect(of(6)).toMatchObject([{ value: 2, instead: 4 }]);
	});

	it("does not offer what was declined, nor an old age", () => {
		expect(
			ids([told("role", "Side"), told("age", "30", 0)], {
				ours: { ...none, passed: ["sexualPosition:6"] },
			}),
		).toEqual([]);
	});

	it("marks health, so that it is not ticked", () => {
		expect(
			suggestionsFrom({
				told: [told("health", "PrEP"), told("hiv", "Negative")],
				...{ theirs: null, ours: none, tags, now: NOW },
			}).every(({ health }) => health),
		).toBe(true);
	});
});

it("adds to the tags that he has already", () => {
	const theirs = { profileTags: ["pits"] };
	const suggestions = suggestionsFrom({
		told: [told("tag", "feet"), told("role", "Side")],
		...{ theirs, ours: none, tags, now: NOW },
	});
	expect(changesFrom({ suggestions, theirs, given: {} })).toEqual({
		profileTags: ["pits", "feet"],
		sexualPosition: 6,
	});
});

it("reads newest-first chats in their order, with question and no", async () => {
	const messages = [
		{ id: "4", at: 4, mine: false, text: "sorry, you're not my type" },
		{ id: "3", at: 3, mine: false, text: null },
		{ id: "2", at: 2, mine: false, text: "Bottom" },
		{ id: "1", at: 1, mine: true, text: "Role?" },
	];
	const telling = await tellingOf([{ messages }] as never);
	expect(telling).toEqual({
		told: [
			{
				...{ what: "role", value: "Bottom", when: 2 },
				...{ said: "Bottom", question: "Role?" },
			},
		],
		saidNo: "sorry, you're not my type",
	});
});
