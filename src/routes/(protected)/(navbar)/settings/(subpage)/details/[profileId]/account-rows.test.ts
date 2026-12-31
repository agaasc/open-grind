import { expect, it } from "vitest";

import { accountsIn, isWrong, rowsOf } from "./account-rows";

it("has a place for each network, those of a profile first", () => {
	const rows = rowsOf([
		{ network: "telegram", handle: "example_one" },
		{ network: "telegram", handle: "example_two" },
		{ network: "viber", handle: "+46701740605" },
	]);
	expect(rows.slice(0, 5).map(({ network }) => network)).toEqual([
		...["instagram", "x", "facebook", "telegram", "telegram"],
	]);
	expect(rows).toHaveLength(10);
	expect(accountsIn(rows)).toHaveLength(3);
	expect(accountsIn(rows)[2]).toEqual({
		...{ network: "viber", handle: "+46701740605" },
	});
});

it("reads links and tells what can not be an account", () => {
	expect(
		accountsIn([
			{
				network: "instagram",
				typed: "https://www.instagram.com/example.name/",
			},
		]),
	).toEqual([{ network: "instagram", handle: "example.name" }]);
	expect(isWrong({ network: "x", typed: "two words" })).toBe(true);
	expect(isWrong({ network: "x", typed: null })).toBe(false);
	// Without its country nobody can be called.
	expect(isWrong({ network: "whatsapp", typed: "0701740605" })).toBe(true);
});
