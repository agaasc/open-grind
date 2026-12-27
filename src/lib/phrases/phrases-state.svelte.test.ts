import { beforeEach, expect, it, vi } from "vitest";

import type { Phrases } from "./model";

const mocks = vi.hoisted(() => ({
	get: vi.fn(),
	create: vi.fn(),
	remove: vi.fn(),
	stored: { phrases: { device: {}, copies: {} } as unknown },
}));
vi.mock("#lib/api/messaging/phrases.ts", () => ({
	getPhrases: mocks.get,
	createPhrase: mocks.create,
	deletePhrase: mocks.remove,
}));
vi.mock("#lib/api/users/profiles.ts", () => ({
	getProfile: () => Promise.resolve({ displayName: "Old me" }),
}));
vi.mock("#lib/app-data/preferences.svelte.ts", () => ({
	preferencesSnapshot: () => mocks.stored,
	setPreferences: (values: object) => {
		Object.assign(mocks.stored, values);
		return Promise.resolve();
	},
}));

const { PhrasesState } = await import("./phrases-state.svelte");
const stored = () => mocks.stored.phrases as Phrases;

beforeEach(() => {
	vi.resetAllMocks();
	mocks.stored.phrases = { device: {}, copies: {} };
});

it("brings the messages of one account to another without uploading them", async () => {
	mocks.get.mockResolvedValue([{ id: "x", text: "Dinner first" }]);
	await new PhrasesState(1).load();
	expect(stored().copies["1"]?.name).toBe("Old me");

	mocks.get.mockResolvedValue([]);
	const other = new PhrasesState(2);
	await other.load();
	const [copy] = other.toImport;
	await other.addToDevice(copy!.phrases.map(({ text }) => text));
	expect(other.onDevice.map(({ text }) => text)).toEqual(["Dinner first"]);
	await other.setOnDevice({ id: other.onDevice[0]!.id, text: "Changed" });
	expect(other.onDevice[0]?.text).toBe("Changed");
	expect(mocks.create).not.toHaveBeenCalled();
	expect(mocks.remove).not.toHaveBeenCalled();
});

it("shows the copy when Grindr does not answer", async () => {
	vi.spyOn(console, "error").mockReturnValue(undefined);
	mocks.get.mockResolvedValueOnce([{ id: "x", text: "Hi" }]);
	await new PhrasesState(1).load();
	mocks.get.mockRejectedValueOnce(new Error("offline"));
	const later = new PhrasesState(1);
	await later.load();
	expect(later.onAccount).toEqual([{ id: "x", text: "Hi" }]);
	expect(later.failure).toBeInstanceOf(Error);
});

it("saves a changed text before the old one goes", async () => {
	mocks.get.mockResolvedValue([]);
	mocks.create.mockRejectedValueOnce(new Error("no"));
	const state = new PhrasesState(1);
	await expect(
		state.changeOnAccount({ id: "x", text: "New" }),
	).rejects.toThrow();
	expect(mocks.remove).not.toHaveBeenCalled();
	await state.changeOnAccount({ id: "x", text: "New" });
	expect(mocks.remove).toHaveBeenCalledWith("x");
});
