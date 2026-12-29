import { expect, it } from "vitest";

import { personSchema } from "#lib/private-history/model.ts";
import { samePerson } from "./same";

const marco = personSchema.parse({
	...{ kind: "person", id: "marco", profileId: 5, name: "Marco" },
	...{ createdAt: 1, updatedAt: 1 },
});
const account = (handle: string) => ({
	...{ network: "instagram" as const, handle },
});

it("knows someone by his number or his account", () => {
	const known = [
		{
			person: marco,
			numbers: ["+447700900123"],
			accounts: [account("marco.example")],
		},
	];
	const same = (numbers: string[], handles: string[] = []) =>
		samePerson({ numbers, accounts: handles.map(account) }, known)?.id;
	expect(same(["07700 900123"])).toBe("marco");
	expect(same([], ["marco.example"])).toBe("marco");
	expect(same(["+447700900999"], ["someone.else"])).toBeUndefined();
	expect(same([])).toBeUndefined();
});
