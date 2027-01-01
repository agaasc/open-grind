import { describe, expect, it } from "vitest";

import { defaultSettings, readPrivateRecords } from "./model";
import { meaningOf, onceEach } from "./words";

const times = { createdAt: 1, updatedAt: 9 };

describe("tags that mean the same", () => {
	it("are found by word, emoji, spelling and Grindr's own name", () => {
		expect(
			onceEach(["Armpits", "pits", "🦶 Feet", "feet", "Hand-job"]),
		).toEqual(["Armpits", "🦶 Feet", "Hand-job"]);
		expect(onceEach(["Rim", "rimming", "Kiss", "kissing"])).toEqual([
			"Rim",
			"Kiss",
		]);
		expect(onceEach(["Kiss", "Making out"])).toHaveLength(2);
		const texts = new Map([
			["feet", "Πόδια"],
			["gear_x", "Rubber"],
		]);
		expect(onceEach(["feet", "Πόδια", "Feet"], texts)).toEqual(["feet"]);
		expect(meaningOf("rubber", texts)).toBe(meaningOf("gear_x", texts));
	});

	it("leaves the tags there are from the start alone", () => {
		const { settings } = readPrivateRecords([]);
		expect(settings).toEqual(defaultSettings());
	});

	it("are there once after an import, and in every meet", () => {
		const { settings, meetings, people, plans } = readPrivateRecords([
			{
				...{ kind: "meeting", v: 2, id: "m", at: 5, people: ["a"] },
				...{ ...times, did: ["Bottoming", "I bottomed", "Boots"] },
			},
			{
				...{ kind: "person", v: 2, id: "a", name: "", ...times },
				...{
					profileId: null,
					tastes: { pits: "likes", Armpits: "likes" },
				},
			},
			{
				...{ kind: "plan", v: 2, id: "p", people: ["a"], at: 9 },
				...{ time: "time", agreed: ["Pits", "Armpits"], ...times },
			},
			{
				...{ kind: "settings", v: 2 },
				tagGroups: [
					{ name: "Action", tags: ["I bottomed", "Bottoming"] },
					{ name: "Kink", tags: ["Armpits", "💪 armpits", "Boots"] },
					{ name: "Body", tags: ["Pits"] },
				],
			},
		]);
		expect(settings.tagGroups).toEqual([
			{ name: "Action", tags: ["I bottomed"] },
			{ name: "Kink", tags: ["Armpits", "Boots"] },
		]);
		expect(meetings[0]?.did).toEqual(["I bottomed", "Boots"]);
		expect(people[0]?.tastes).toEqual({ Armpits: "likes" });
		expect(plans[0]?.agreed).toEqual(["Pits"]);
	});
});
