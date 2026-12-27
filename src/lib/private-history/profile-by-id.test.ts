import { describe, expect, it, vi } from "vitest";

const { getProfiles, chats } = vi.hoisted(() => ({
	getProfiles: vi.fn(),
	chats: [{ profileId: 7000, name: "Theo", photo: "old" }],
}));
vi.mock("#lib/api/users/profiles.ts", () => ({ getProfiles }));
vi.mock("#lib/chat-cache/chat-cache.svelte.ts", () => ({
	chatCache: () => ({ chats }),
}));
vi.mock("#lib/old-chats/old-chats.svelte.ts", () => ({
	oldChats: { accounts: [] },
}));

import { profileById, readProfileId } from "./profile-by-id";

describe("readProfileId", () => {
	it("takes a pasted ID and leaves names alone", () => {
		expect(readProfileId(" 123456789\n")).toBe(123456789);
		for (const text of ["", "Theo", "Theo 1990", "33", "12 34567"])
			expect(readProfileId(text)).toBeNull();
	});
});

describe("profileById", () => {
	it("asks Grindr for the name and the photo", async () => {
		getProfiles.mockResolvedValue([
			{ displayName: "Teo", medias: [{ mediaHash: "new" }] },
		]);
		expect(await profileById(7000)).toEqual({
			...{ profileId: 7000, name: "Teo", photo: "new" },
		});
	});

	it("falls back to the chats when Grindr shows nobody", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		const theo = { profileId: 7000, name: "Theo", photo: "old" };
		getProfiles.mockResolvedValue([]);
		expect(await profileById(7000)).toEqual(theo);
		expect(await profileById(7001)).toBeNull();
		getProfiles.mockRejectedValue(new Error("offline"));
		expect(await profileById(7000)).toEqual(theo);
	});
});
