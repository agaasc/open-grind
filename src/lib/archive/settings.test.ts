// @vitest-environment jsdom

import { beforeEach, describe, expect, it, vi } from "vitest";

const { preferences } = vi.hoisted(() => ({
	preferences: { moods: {} as Record<string, unknown>, stayOnline: true },
}));
vi.mock("#lib/app-data/preferences.svelte.ts", () => ({
	preferencesSnapshot: () => ({
		...current,
		...structuredClone(preferences),
	}),
	setPreferences: vi.fn(),
}));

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
	hapticFeedback: true,
	moods: {},
	phones: {},
	phrases: { device: {}, copies: {} },
	places: {},
	revealMessageRead: false,
	revealProfileViews: false,
	showMatureContent: false,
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

	it("survives nonsense", () => {
		expect(readStamped("{")).toEqual({});
		expect(readStamped('{"units":1}')).toEqual({});
		expect(readStamped('{"geohash":{"value":"x","at":1}}')).toEqual({});
		expect(readStamped(null)).toEqual({});
	});
});

describe("moods", () => {
	beforeEach(() => localStorage.clear());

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
