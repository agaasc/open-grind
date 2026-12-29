import { beforeEach, expect, it, vi } from "vitest";

import type { Socials } from "./model";

const held = vi.hoisted(() => ({ socials: {} as Socials }));
vi.mock("#lib/app-data/preferences.svelte.ts", () => ({
	preferencesSnapshot: () => held,
	setPreferences: async (changed: { socials: Socials }) => {
		await Promise.resolve();
		Object.assign(held, changed);
	},
}));
vi.mock("#lib/phones/phones.svelte.ts", () => ({ chatsWith: () => [] }));

const { accountsOf, keepOfficialAccounts, replaceAccount } =
	await import("./socials.svelte");

type Load = Parameters<typeof keepOfficialAccounts>[0];
const load = (profileId: number, instagram: string | null, twitter?: string) =>
	({
		profileId,
		profile: {
			...{ displayName: "James", medias: [] },
			socialNetworks: {
				instagram: { userId: instagram },
				...(twitter ? { twitter: { userId: twitter } } : {}),
			},
		},
	}) as unknown as Load;
const handles = (id: number) => accountsOf(id).map(({ handle }) => handle);

beforeEach(() => {
	held.socials = {};
});

it("keeps what he shows, also after he takes it down", async () => {
	await keepOfficialAccounts(load(1, "James_Example", "jamesx"));
	await keepOfficialAccounts(load(1, null));
	expect(handles(1)).toEqual(["James_Example", "jamesx"]);
	await keepOfficialAccounts(load(1, "james.new"));
	expect(handles(1)).toEqual(["James_Example", "jamesx", "james.new"]);
});

it("loses none when several profiles load at once", async () => {
	await Promise.all([
		keepOfficialAccounts(load(1, "one.example")),
		keepOfficialAccounts(load(2, "two.example")),
		keepOfficialAccounts(load(1, "one.example")),
	]);
	expect([handles(1), handles(2)]).toEqual([
		["one.example"],
		["two.example"],
	]);
});

it("does not bring back what was removed or changed", async () => {
	const owner = { profileId: 1, name: null, photo: null };
	await keepOfficialAccounts(load(1, "james.example"));
	const [old = null] = accountsOf(1);
	await replaceAccount(owner, { old, next: null });
	await keepOfficialAccounts(load(1, "james.example"));
	expect(handles(1)).toEqual([]);
});

it("writes nothing for a profile without any", async () => {
	await keepOfficialAccounts(load(1, null));
	expect(held.socials).toEqual({});
});
