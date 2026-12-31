// @vitest-environment jsdom

import { beforeEach, describe, expect, it, vi } from "vitest";

const { preferences } = vi.hoisted(() => ({
	preferences: { moods: {} as Record<string, unknown>, stayOnline: true },
}));
vi.mock("#lib/app-data/preferences.svelte.ts", () => ({
	defaultPreferences: () => current,
	preferencesSnapshot: () => ({
		...current,
		...structuredClone(preferences),
	}),
	setPreferences: vi.fn(),
}));

import { deletedMood, type Mood, type Moods } from "#lib/moods/model.ts";
import {
	mergeStamped,
	ownSettings,
	readStamped,
	stampChanges,
} from "./settings";

const current = {
	accentColor: null,
	backdropBlurQuality: null,
	chatCacheEnabled: true,
	cities: {},
	details: {},
	giphyConsent: false,
	gridDistance: null,
	gridSearchFilters: undefined,
	hapticFeedback: true,
	health: {},
	together: { reminders: { byMyMeets: true, at: 0 }, shown: {} },
	moods: {},
	phones: {},
	phrases: { device: {}, copies: {} },
	places: {},
	revealMessageRead: false,
	revealProfileViews: false,
	rightNowDistance: null,
	rightNowFeedFilters: undefined,
	socials: {},
	stayOnline: true,
	units: "metric" as const,
};

describe("shared settings", () => {
	it("dates only what was changed since the last look", () => {
		const first = stampChanges({ current, seen: {}, now: 10 });
		expect(first.units).toEqual({ value: "metric", at: 0 });
		const next = stampChanges({
			current: { ...current, stayOnline: false },
			seen: first,
			now: 20,
		});
		expect(next.stayOnline).toEqual({ value: false, at: 20 });
		expect(next.units?.at).toBe(0);
	});

	it("lets the later change win, setting by setting", () => {
		const ours = {
			units: { value: "metric", at: 5 },
			stayOnline: { value: true, at: 9 },
		};
		const theirs = {
			units: { value: "imperial", at: 7 },
			stayOnline: { value: false, at: 8 },
		};
		expect(mergeStamped(ours, theirs)).toEqual({
			units: { value: "imperial", at: 7 },
			stayOnline: { value: true, at: 9 },
		});
		expect(mergeStamped(theirs, ours)).toEqual(mergeStamped(ours, theirs));
	});

	it("keeps a new device from overwriting an old one", () => {
		const fresh = stampChanges({ current, seen: {}, now: 100 });
		const old = { units: { value: "imperial", at: 3 } };
		expect(mergeStamped(old, fresh).units?.value).toBe("imperial");
		expect(mergeStamped(fresh, old).units?.value).toBe("imperial");
	});

	it("prefers what somebody chose when nobody knows when", () => {
		const fresh = stampChanges({ current, seen: {}, now: 100 });
		const used = stampChanges({
			current: { ...current, accentColor: "#112233", stayOnline: false },
			seen: {},
			now: 100,
		});
		for (const both of [
			mergeStamped(fresh, used),
			mergeStamped(used, fresh),
		]) {
			expect(both.accentColor?.value).toBe("#112233");
			expect(both.stayOnline?.value).toBe(false);
		}
	});

	it("reads what it knows from a newer version", () => {
		const text = '{"units":{"value":"metric","at":1},"later":{"at":"x"}}';
		expect(readStamped(text)).toEqual({
			units: { value: "metric", at: 1 },
		});
	});

	it("survives nonsense", () => {
		expect(readStamped("{")).toEqual({});
		expect(readStamped('{"units":1}')).toEqual({});
		expect(readStamped('{"geohash":{"value":"x","at":1}}')).toEqual({});
		expect(readStamped(null)).toEqual({});
	});
});

const mood = (id: string, name = id): Mood => ({
	...{ id, name, photos: [], displayName: "", aboutMe: "" },
	...{ sexualPosition: null, lookingFor: [], profileTags: [] },
});
const names = (stamped: ReturnType<typeof mergeStamped>, owner = "1") =>
	(stamped.moods?.value as Moods)[owner]?.map(({ name }) => name);

describe("moods", () => {
	beforeEach(() => localStorage.clear());

	it.each([
		[0, 0],
		[5, 0],
		[0, 5],
	])("of both devices stay, changed at %i and %i", (here, there) => {
		const ours = { moods: { value: { "1": [mood("a")] }, at: here } };
		const theirs = {
			moods: { value: { "1": [mood("b")], "2": [mood("c")] }, at: there },
		};
		const merged = mergeStamped(ours, theirs);
		expect(names(merged)?.toSorted()).toEqual(["a", "b"]);
		expect(names(merged, "2")).toEqual(["c"]);
		expect(mergeStamped(theirs, ours)).toEqual(merged);
		// The next exchange has nothing left to do.
		expect(mergeStamped(ours, merged)).toEqual(merged);
		expect(mergeStamped(merged, theirs)).toEqual(merged);
	});

	it("come to a device that has none yet", () => {
		const fresh = { moods: { value: {}, at: 0 } };
		const theirs = { moods: { value: { "1": [mood("a")] }, at: 0 } };
		expect(names(mergeStamped(fresh, theirs))).toEqual(["a"]);
		const busy = { moods: { value: {}, at: 9 } };
		expect(names(mergeStamped(busy, theirs))).toEqual(["a"]);
	});

	it("count as they were changed last, and stay deleted", () => {
		const older = {
			moods: { value: { "1": [mood("a"), mood("b")] }, at: 3 },
		};
		const newer = {
			moods: {
				value: deletedMood(
					{ "1": [mood("a", "new"), mood("b")] },
					...(["1", "b"] as const),
				),
				at: 4,
			},
		};
		for (const both of [
			mergeStamped(older, newer),
			mergeStamped(newer, older),
		])
			expect(names(both)).toEqual(["new"]);
	});

	it("never lie readable in the notes, yet a change is still seen", () => {
		preferences.moods = { "1": [{ aboutMe: "In charge" }] };
		expect(ownSettings(10).moods?.at).toBe(0);
		expect(JSON.stringify({ ...localStorage })).not.toContain("charge");
		expect(ownSettings(20).moods).toEqual({
			...{ value: preferences.moods, at: 0 },
		});
		preferences.moods = { "1": [{ aboutMe: "Relaxed" }] };
		expect(ownSettings(30).moods?.at).toBe(30);
		expect(ownSettings(40).moods?.at).toBe(30);
	});
});

describe("two devices and one folder", () => {
	const at = 5;
	const both = (one: object, other: object) => [one, other] as const;
	const phone = {
		accentColor: { value: "#112233", at },
		moods: { value: { "1": [mood("work"), mood("night")] }, at: 0 },
		units: { value: "imperial", at: 0 },
		stayOnline: { value: false, at: 9 },
	};
	const tablet = {
		accentColor: { value: null, at: 0 },
		moods: { value: { "1": [mood("beach")] }, at: 7 },
		units: { value: "metric", at: 0 },
		stayOnline: { value: true, at: 3 },
	};

	it.each([both(phone, tablet), both(tablet, phone)])(
		"end up the same, whoever comes first",
		(first, second) => {
			let folder = readStamped(null);
			const sync = (device: object) => {
				folder = mergeStamped(device, folder);
				return structuredClone(folder);
			};
			const devices = [structuredClone(first), structuredClone(second)];
			for (let round = 0; round < 2; round++)
				for (const [index, device] of devices.entries())
					devices[index] = sync(device);
			expect(devices[0]).toEqual(devices[1]);
			expect(names(folder)?.toSorted()).toEqual([
				...["beach", "night", "work"],
			]);
			expect(folder.accentColor?.value).toBe("#112233");
			expect(folder.units?.value).toBe("imperial");
			expect(folder.stayOnline?.value).toBe(false);
			// Then nothing changes any more.
			const before = JSON.stringify(folder);
			for (const device of devices) sync(device);
			expect(JSON.stringify(folder)).toBe(before);
		},
	);

	it("a mood deleted on one goes from the other", () => {
		const has = { moods: { value: { "1": [mood("a"), mood("b")] }, at } };
		const gone = {
			moods: { value: deletedMood(has.moods.value, "1", "a"), at: 6 },
		};
		const folder = mergeStamped(gone, has);
		expect(names(mergeStamped(has, folder))).toEqual(["b"]);
	});
});
