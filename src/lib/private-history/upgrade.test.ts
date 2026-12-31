import { describe, expect, it } from "vitest";

import { likedTags, readPrivateRecords, recordKey } from "./model";

const person = (fields: object) =>
	readPrivateRecords([
		{
			...{ kind: "person", id: "a", profileId: 1, name: "Theo" },
			...{ createdAt: 1, updatedAt: 9, ...fields },
		},
	]).people[0]!;
const meeting = (fields: object) =>
	readPrivateRecords([
		{
			...{ kind: "meeting", id: "m", at: 5, people: ["a"] },
			...{ createdAt: 1, updatedAt: 9 },
			...{ did: { me: [], him: [], both: [] }, ...fields },
		},
	]).meetings[0]!;

describe("someone of an earlier version", () => {
	const when = { statusAt: 7 };

	it("keeps what was noted, in its own place", () => {
		expect(person({ status: "met", ...when })).toMatchObject({
			...{ met: true, metAt: 7, verdict: null, step: null, no: null },
			before: { status: "met", statusAt: 7 },
		});
		expect(person({ status: "prospective", ...when })).toMatchObject({
			...{ met: false, step: "like", stepAt: 7 },
		});
		expect(
			person({ status: "notForMe", reason: "notMyType", ...when }).no,
		).toEqual({ by: "me", reason: "notMyType", at: 7 });
		expect(person({ status: "notIntoMe" }).no).toEqual({
			...{ by: "him", reason: null, at: null },
		});
	});

	it("dates him, unless he is the partner", () => {
		const dating = { status: "dating" };
		expect(person(dating).relation).toBe("dating");
		expect(person({ ...dating, relation: "friend" })).toMatchObject({
			relation: "dating",
			before: { relation: "friend" },
		});
		expect(person({ ...dating, relation: "partner" }).relation).toBe(
			"partner",
		);
		expect(person({ relation: "ex" }).relation).toBe("ex");
	});

	it("is newer than the old one, but only just", () => {
		expect(person({}).updatedAt).toBe(10);
		const read = person({ v: 2, step: "both" });
		expect([read.updatedAt, read.before]).toEqual([9, undefined]);
	});
});

describe("a meeting of an earlier version", () => {
	it("knows what it was", () => {
		expect(meeting({}).what).toEqual(["sex"]);
		expect(meeting({ type: "hookup" }).what).toEqual(["sex"]);
		expect(meeting({ type: "date" }).what).toEqual(["date"]);
		expect(meeting({ type: "hi" }).what).toEqual(["hi"]);
	});

	it("happened at his place", () => {
		expect(meeting({ place: "Their place" }).place).toBe("His place");
		expect(meeting({ place: "Boat" }).place).toBe("Boat");
	});

	it("has one list, which says who was top and who was bottom", () => {
		const did = {
			me: ["Bottoming", "Oral"],
			him: ["Topping", "Oral", "Rim"],
			both: ["Kiss"],
		};
		const read = meeting({ did });
		expect(read.did).toEqual(["I bottomed", "Oral", "Rim", "Kiss"]);
		expect(read.before).toEqual({ did });
		expect(
			meeting({ did: { me: ["Topping"], him: [], both: ["Topping"] } })
				.did,
		).toEqual(["I topped", "Topping"]);
	});
});

describe("settings of an earlier version", () => {
	const tagGroups = [
		{ name: "Action", tags: ["Bottoming", "Juggling", "Topping"] },
	];
	const old = {
		...{ kind: "settings", shakeToHide: false, tagGroups },
		places: ["Their place", "Boat"],
		...{ myKinks: ["Feet"], updatedAt: 3 },
	};

	it("turn his kinks into what he likes, and keep his own tags", () => {
		const { settings } = readPrivateRecords([old]);
		expect(likedTags(settings)).toEqual(["Feet"]);
		expect(settings.tagGroups).toEqual([
			{ name: "Action", tags: ["I bottomed", "Juggling", "I topped"] },
		]);
		expect(settings.places).toEqual(["His place", "Boat"]);
		expect(settings.shakeToHide).toBe(false);
		expect(settings.before).toEqual({
			...{ myKinks: ["Feet"], tagGroups },
			places: ["Their place", "Boat"],
		});
	});
});

it("tells which ones were old, and reads them the same way again", () => {
	const read = readPrivateRecords([
		{
			...{ kind: "person", id: "a", profileId: 1, name: "Theo" },
			...{ status: "met", createdAt: 1, updatedAt: 9 },
		},
		{
			...{ kind: "plan", id: "p", people: ["a"] },
			...{ createdAt: 1, updatedAt: 9 },
		},
	]);
	expect(read.upgraded.map(recordKey)).toEqual(["person:a"]);
	expect(read.plans).toHaveLength(1);
	const again = readPrivateRecords(
		JSON.parse(JSON.stringify(read.upgraded)) as unknown,
	);
	expect(again.upgraded).toEqual([]);
	expect(again.people).toEqual(read.people);
});
