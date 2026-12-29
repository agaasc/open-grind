import { expect, it } from "vitest";

import { applyChanges, type Details, mergeDetails } from "./model";

const entry = (
	given: Details[string]["given"],
	at: Record<string, number>,
): Details => ({ "7": { given, at, declined: [], name: "A", photo: null } });

it("gives a detail and takes it back", () => {
	const none = { given: {}, at: {} };
	const one = applyChanges({
		known: none,
		changes: { sexualPosition: 1, displayName: "Theo" },
		now: 5,
	});
	expect(one.given).toEqual({ sexualPosition: 1, displayName: "Theo" });
	const two = applyChanges({
		known: one,
		changes: { sexualPosition: null },
		now: 9,
	});
	expect(two.given).toEqual({ displayName: "Theo" });
	expect(two.at).toEqual({ sexualPosition: 9, displayName: 5 });
});

it("puts together what two devices know, the later word for each", () => {
	const phone = entry(
		{ displayName: "Theo", age: 30 },
		{ displayName: 5, age: 5 },
	);
	const tablet = entry(
		{ sexualPosition: 1, age: 31 },
		{ sexualPosition: 3, age: 7, displayName: 2 },
	);
	const both = { displayName: "Theo", sexualPosition: 1, age: 31 };
	expect(mergeDetails(phone, tablet)["7"]?.given).toEqual(both);
	expect(mergeDetails(tablet, phone)["7"]?.given).toEqual(both);
});

it("does not bring back what was taken away later", () => {
	const kept = entry({ age: 30 }, { age: 5 });
	const removed = entry({}, { age: 8 });
	expect(mergeDetails(kept, removed)["7"]?.given).toEqual({});
	expect(mergeDetails(removed, kept)["7"]?.given).toEqual({});
});

it("keeps what was passed over on either device", () => {
	const one = (passed?: string[]) => ({
		"7": {
			...{ given: {}, at: {}, declined: [], name: null, photo: null },
			...(passed && { passed }),
		},
	});
	expect(mergeDetails(one(["a"]), one(["a", "b"]))["7"]?.passed).toEqual([
		"a",
		"b",
	]);
	expect(mergeDetails(one(), one())["7"]).not.toHaveProperty("passed");
});
