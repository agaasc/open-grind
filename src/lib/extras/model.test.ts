import { describe, expect, it } from "vitest";

import { allExtras, isOn, neededBy, readChoice, withExtra } from "./model";

const all = { original: false, off: [] };

describe("extra features", () => {
	it("are all on at first, and after something unreadable", () => {
		expect(allExtras).toHaveLength(30);
		for (const stored of [null, "", "[", "null", '{"off":3}'])
			expect(readChoice(stored)).toEqual(all);
		expect(readChoice('{"off":["city","later"]}').off).toEqual(["city"]);
	});

	it("turn off together with what needs them", () => {
		expect(neededBy("vault", all)).toEqual(["saveFromChats"]);
		const without = withExtra(all, { id: "vault", on: false });
		expect(without.off).toEqual(["vault", "saveFromChats"]);
		expect(neededBy("vault", without)).toEqual([]);
		// The one that needs it brings it back, the other way round it waits.
		expect(
			withExtra(without, { id: "saveFromChats", on: true }).off,
		).toEqual([]);
		expect(withExtra(without, { id: "vault", on: true }).off).toEqual([
			"saveFromChats",
		]);
	});

	it("are all gone in the original, which forgets no choice", () => {
		const choice = { original: true, off: ["city"] as const };
		expect(allExtras.some((id) => isOn(id, choice))).toBe(false);
		const back = { ...choice, original: false };
		expect(allExtras.filter((id) => !isOn(id, back))).toEqual(["city"]);
	});
});
