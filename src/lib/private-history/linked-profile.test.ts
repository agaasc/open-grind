import { beforeEach, expect, it, vi } from "vitest";

const here = vi.hoisted(() => ({
	chats: [] as unknown[],
	old: [] as unknown[],
	saved: new Map<number, unknown>(),
	tiles: new Map<number, unknown>(),
}));
vi.mock("#lib/chat-cache/chat-cache.svelte.ts", () => ({
	chatCache: () => ({ chats: here.chats }),
}));
vi.mock("#lib/old-chats/old-chats.svelte.ts", () => ({
	oldChats: {
		get accounts() {
			return [{ chats: here.old }];
		},
	},
}));
vi.mock("#lib/grid/grid-state.svelte.ts", () => ({
	gridState: { profileById: (id: number) => here.tiles.get(id) ?? null },
}));
vi.mock("#lib/saved-profiles/saved-profiles.svelte.ts", () => ({
	savedFace: () => "face",
	savedProfiles: { of: (id: number) => here.saved.get(id) ?? null },
}));

import { linkedProfiles } from "./linked-profile";

const saved = (change = {}) => ({
	...{ name: "Saved", age: 30, photos: ["a"], gone: null, blockedAt: null },
	...change,
});

beforeEach(() => {
	here.chats = [{ profileId: 1, name: "Chat", photo: "c" }];
	here.old = [
		{ profileId: 1, name: "Older", photo: null },
		{ profileId: 2, name: "Old", photo: null },
	];
	here.saved = new Map();
	here.tiles = new Map();
});

it("takes the name from where it is newest", () => {
	expect(linkedProfiles()(1)).toMatchObject({ name: "Chat", photo: "c" });
	expect(linkedProfiles()(2)).toMatchObject({ name: "Old", kept: false });
	expect(linkedProfiles()(3)).toMatchObject({ name: null, gone: null });
	here.saved.set(1, saved());
	expect(linkedProfiles()(1)).toMatchObject({
		...{ name: "Saved", photo: "a", face: "face", kept: true },
	});
	here.tiles.set(1, { type: "rendered", displayName: "Now" });
	expect(linkedProfiles()(1).name).toBe("Now");
});

it("knows who is gone, and by whom", () => {
	const gone = () => linkedProfiles()(1).gone;
	expect(gone()).toBeNull();
	here.chats = [{ profileId: 1, name: "", info: { at: 1, profile: null } }];
	expect(gone()).toBe("nobody");
	// Seen since then, so the note of the chat is out of date.
	here.saved.set(1, saved());
	expect(gone()).toBeNull();
	here.saved.set(1, saved({ gone: { at: 2, blocked: false } }));
	expect(gone()).toBe("nobody");
	here.saved.set(1, saved({ gone: { at: 2, blocked: true } }));
	expect(gone()).toBe("them");
	here.saved.set(1, saved({ blockedAt: 3 }));
	expect(gone()).toBe("us");
});
