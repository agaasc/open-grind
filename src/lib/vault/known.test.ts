import { beforeEach, expect, it, vi } from "vitest";

import { VaultKnown } from "./known.svelte";

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({ invoke }));

let file: string | null = null;
const held = (id: string, origin: string) => ({
	origin,
	group: {
		...{ id, source: "received" as const, title: null },
		...{ profilePhotos: false, person: null, profileId: 1 },
	},
});

beforeEach(() => {
	file = null;
	invoke.mockImplementation((cmd: string, args?: { content: string }) => {
		if (cmd === "vault_known_save") file = args!.content;
		return Promise.resolve(cmd === "vault_known_load" ? file : null);
	});
});

it("still knows after a restart, and forgets what is removed", async () => {
	const known = new VaultKnown();
	known.replace([held("a", "1"), held("a", "2")]);
	known.add(held("b", "3"));
	await vi.waitFor(() => expect(file).toContain('"3"'));

	const later = new VaultKnown();
	expect(later.has("a")).toBe(false);
	await later.load();
	expect(later.has("a", "2")).toBe(true);
	expect(later.has("a", "3")).toBe(false);
	expect(later.has("b")).toBe(true);
	later.replace([held("b", "3")]);
	expect(later.has("a")).toBe(false);
});

it("knows whose photos are in there, except from an older version", async () => {
	file = JSON.stringify([["old", ["9"]]]);
	const known = new VaultKnown();
	await known.load();
	expect(known.has("old", "9")).toBe(true);
	expect(known.hasFrom(1)).toBe(false);
	known.add(held("a", "1"));
	expect(known.hasFrom(1)).toBe(true);
	await vi.waitFor(() => expect(file).toContain('"a"'));
	const later = new VaultKnown();
	await later.load();
	expect(later.hasFrom(1)).toBe(true);
	expect(later.hasFrom(2)).toBe(false);
	expect(later.has("old", "9")).toBe(true);
});
