import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { forgettable, type SavedProfile, type Seen } from "./model";
import { SavedProfilesState, thumbId } from "./saved-profiles-state.svelte";
import type { SavedProfilesStore, SavedRecord } from "./store";

const DAY = 24 * 60 * 60 * 1000;
const START = 1_800_000_000_000;

const seen = (id: number, changes: Partial<Seen> = {}): Seen => ({
	...{ id, name: `Name ${id}`, age: 30, photos: [`photo${id}`] },
	...{ favorite: false, ...changes },
});

function setUp(held: SavedRecord[] = []) {
	const store = {
		load: vi.fn(() => Promise.resolve(held)),
		write: vi.fn((_: SavedRecord[]) => Promise.resolve()),
		remove: vi.fn(() => Promise.resolve()),
		photo: vi.fn((_: { id: string; url: string }) => Promise.resolve()),
		size: vi.fn(() => Promise.resolve(0)),
		clear: vi.fn(() => Promise.resolve()),
	} satisfies SavedProfilesStore;
	const state = new SavedProfilesState({
		...{ store, enabled: () => true, photoWait: 0 },
	});
	return { store, state };
}

beforeEach(() => {
	vi.useFakeTimers({ now: START });
});
afterEach(() => {
	vi.useRealTimers();
});

describe("saved profiles", () => {
	it("writes who is new or changed, and no one else", async () => {
		const { store, state } = setUp();
		await state.load();
		state.see([seen(1), seen(2)]);
		await vi.advanceTimersByTimeAsync(4000);
		const written = () =>
			store.write.mock.calls.flatMap(([records]) =>
				records.map((record) => (record as SavedProfile).id),
			);
		expect(new Set(written())).toEqual(new Set([1, 2]));
		await vi.advanceTimersByTimeAsync(10_000);
		store.write.mockClear();
		state.see([seen(1), seen(2, { name: "New name" })]);
		await vi.advanceTimersByTimeAsync(4000);
		expect(written()).toEqual([2]);
	});

	it("fetches a new photo, and drops the copy of the old one", async () => {
		const { store, state } = setUp();
		await state.load();
		state.see([seen(1)]);
		await vi.advanceTimersByTimeAsync(100);
		expect(state.of(1)?.kept).toEqual([thumbId("photo1")]);
		state.see([seen(1, { photos: ["newer"] })]);
		await vi.advanceTimersByTimeAsync(100);
		expect(state.of(1)?.kept).toEqual([thumbId("newer")]);
		expect(store.remove).toHaveBeenCalledWith({
			...{ profiles: [], photos: [thumbId("photo1")] },
		});
	});

	it("keeps him as he was when he is blocked or gone", async () => {
		const { state } = setUp();
		await state.load();
		state.see([seen(1), seen(2)]);
		state.noteGrid({ account: 9, query: "q", ids: [1, 2] });
		state.miss({ profileId: 1, by: "them" });
		state.miss({ profileId: 2, by: "us" });
		expect(state.of(1)).toMatchObject({
			...{ name: "Name 1", gone: { blocked: true } },
		});
		expect(state.of(2)?.blockedAt).toBe(START);
		expect(state.grid({ account: 9, query: "q" })).toEqual([]);
		state.unblocked(2);
		state.see([seen(1)]);
		expect(
			state.grid({ account: 9, query: "q" }).map(({ id }) => id),
		).toEqual([1, 2]);
		expect(state.grid({ account: 9, query: "other" })).toEqual([]);
	});

	it("copies the photos of someone who was opened or is blocked first", async () => {
		const { store, state } = setUp();
		await state.load();
		state.see([1, 2, 3, 4].map((id) => seen(id)));
		const profile = {} as Seen["profile"];
		state.see([
			seen(9, { photos: ["a", "b", "c", "d", "e", "f"], profile }),
		]);
		state.miss({ profileId: 9, by: "us" });
		await vi.advanceTimersByTimeAsync(100);
		const asked = store.photo.mock.calls.map(([{ id }]) => id);
		// The one that was under way already comes before.
		expect(asked.slice(1, 8)).toEqual([
			...[thumbId("a"), "a", "b", "c", "d", "e", "f"],
		]);
		expect(asked).toHaveLength(11);
		expect(state.of(9)?.kept).toHaveLength(7);
	});

	it("fetches what a blocked profile misses after a restart", async () => {
		const { store: first, state: before } = setUp();
		await before.load();
		first.photo.mockRejectedValue(new Error("offline"));
		before.see([seen(1), seen(2)]);
		before.miss({ profileId: 1, by: "us" });
		await before.flush();
		const { store, state } = setUp(
			first.write.mock.calls.flatMap(([records]) => records),
		);
		await state.load();
		await vi.advanceTimersByTimeAsync(100);
		expect(store.photo.mock.calls.map(([{ id }]) => id)).toEqual([
			...[thumbId("photo1"), "photo1"],
		]);
	});

	it("keeps the latest photos when he has none now", async () => {
		const { state } = setUp();
		await state.load();
		state.see([seen(1)]);
		state.see([seen(1, { photos: [] })]);
		expect(state.of(1)?.photos).toEqual(["photo1"]);
	});

	it("notes nothing before the list was read", async () => {
		const { store, state } = setUp();
		state.see([seen(1)]);
		await vi.advanceTimersByTimeAsync(4000);
		expect(store.write).not.toHaveBeenCalled();
	});

	it("forgets after the days he chose, but no favorites or chats", () => {
		const profile = (id: number, days: number, favorite = false) =>
			({ id, seenAt: START - days * DAY, favorite }) as SavedProfile;
		const profiles = [
			...[profile(1, 100), profile(2, 100, true)],
			...[profile(3, 100), profile(4, 10)],
		];
		const ids = (days: number | null) =>
			forgettable({
				...{ profiles, days, now: START, chattedWith: new Set([3]) },
			}).map(({ id }) => id);
		expect(ids(90)).toEqual([1]);
		expect(ids(null)).toEqual([]);
	});
});
