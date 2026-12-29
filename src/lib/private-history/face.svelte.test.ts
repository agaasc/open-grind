import { beforeEach, expect, it, vi } from "vitest";

const here = vi.hoisted(() => ({
	own: null as string | null,
	known: {} as Record<string, unknown>,
	open: true,
	journal: null as { name: string } | null,
}));
vi.mock("#lib/app-data/preferences.svelte.ts", () => ({
	preferencesSnapshot: () => ({
		details:
			here.own === null
				? {}
				: { 7: { given: { displayName: here.own }, declined: [] } },
	}),
}));
vi.mock("#lib/extras/extras.svelte.ts", () => ({ extra: () => true }));
vi.mock("#lib/phones/phones.svelte.ts", () => ({ chatsWith: () => [] }));
vi.mock("./private-history.svelte", () => ({}));
vi.mock("#lib/private-history/private-history.svelte.ts", () => ({
	privateHistory: {
		get open() {
			return here.open;
		},
		person: () => here.journal,
	},
}));
vi.mock("./linked-profile", () => ({
	linkedProfiles: () => () => ({
		...{ name: null, photo: null, face: null, gone: null },
		...here.known,
	}),
}));

import { nameFor } from "#lib/details/details.svelte.ts";
import { faceOf, nameOfPerson } from "./face.svelte";

const person = (change = {}) => ({
	...{ name: "", photo: null, profileId: 7 },
	...change,
});

beforeEach(() => {
	Object.assign(here, { own: null, known: {}, open: true, journal: null });
});

it("takes the name we gave, that of the journal, then that on Grindr", () => {
	expect(nameOfPerson(person())).toBe("");
	here.known = { name: "Grindr" };
	expect(nameOfPerson(person())).toBe("Grindr");
	expect(nameOfPerson(person({ name: "Journal" }))).toBe("Journal");
	here.own = "Ours";
	expect(nameOfPerson(person({ name: "Journal" }))).toBe("Ours");
	expect(nameOfPerson(person({ name: "Else", profileId: null }))).toBe(
		"Else",
	);
	expect(nameOfPerson(null)).toBe("");
});

it("shows the copy here only when Grindr shows him no longer", () => {
	here.known = { photo: "hash", face: "copy" };
	expect(faceOf({ person: person({ photo: "old" }) })).toMatchObject({
		...{ photo: "hash", saved: null },
	});
	here.known = { photo: "hash", face: "copy", gone: "them" };
	expect(faceOf({ person: person() }).saved).toBe("copy");
	here.known = {};
	expect(faceOf({ person: person({ photo: "old" }) }).photo).toBe("old");
});

it("lends the name of the journal elsewhere, only while its marks show", () => {
	here.journal = { name: "Journal" };
	expect(nameFor(7, null)).toBe("Journal");
	expect(nameFor(7, "Grindr")).toBe("Grindr");
	here.open = false;
	expect(nameFor(7, null)).toBeNull();
	expect(nameFor(null, null)).toBeNull();
});
