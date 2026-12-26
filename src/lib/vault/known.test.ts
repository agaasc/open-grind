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
