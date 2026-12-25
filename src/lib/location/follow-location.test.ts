import { beforeEach, describe, expect, it, vi } from "vitest";

const calls = vi.hoisted(() => ({
	preferences: { autoUpdateLocation: true, geohash: "u33dc0cpgp00" },
	run: vi.fn(),
	request: { pending: false },
	refresh: vi.fn(() => Promise.resolve()),
	toast: vi.fn(),
	hidden: false,
}));

vi.mock("#lib/app-data/preferences.svelte.ts", () => ({
	preferencesSnapshot: () => calls.preferences,
	setPreferences: vi.fn(),
}));
vi.mock("#lib/grid/grid-state.svelte.ts", () => ({
	gridState: { refreshOrDefer: calls.refresh },
}));
vi.mock("#lib/api/error-toast.ts", () => ({ showErrorToast: calls.toast }));
vi.mock("./location-request.svelte", () => ({
	locationRequest: {
		run: calls.run,
		get pending() {
			return calls.request.pending;
		},
	},
}));

import { decodeGeohash } from "#lib/model/geohash.ts";
import { autoLocation } from "./auto-location";
import { FAILURES_TO_REPORT, LocationFollower } from "./follow-location";

const here = decodeGeohash("u33dc0cpgp00");
const fix = (metersNorth: number) => ({
	status: "ok",
	coords: { lat: here.lat + metersNorth / 111_320, lon: here.lon },
});
const failed = { status: "error", error: "slow", reason: "failed" };

beforeEach(() => {
	vi.clearAllMocks();
	calls.preferences.autoUpdateLocation = true;
	calls.request.pending = false;
	calls.hidden = false;
	vi.stubGlobal("document", {
		get hidden() {
			return calls.hidden;
		},
	});
	autoLocation.resume();
});

describe("following the location", () => {
	it("moves the grid once he is somewhere else", async () => {
		const follower = new LocationFollower();
		calls.run.mockResolvedValue(fix(40));
		expect(await follower.check()).toBe(false);
		expect(calls.refresh).not.toHaveBeenCalled();
		calls.run.mockResolvedValue(fix(400));
		expect(await follower.check()).toBe(false);
		expect(calls.refresh).toHaveBeenCalledOnce();
	});

	it("tries again after a slow fix, and says it once when it stays so", async () => {
		const follower = new LocationFollower();
		calls.run.mockResolvedValue(failed);
		for (let attempt = 1; attempt < FAILURES_TO_REPORT; attempt += 1)
			expect(await follower.check()).toBe(true);
		expect(calls.toast).not.toHaveBeenCalled();
		await follower.check();
		await follower.check();
		expect(calls.toast).toHaveBeenCalledOnce();
	});

	it("leaves the location alone when it is set by hand", async () => {
		calls.preferences.autoUpdateLocation = false;
		await new LocationFollower().check();
		expect(calls.run).not.toHaveBeenCalled();
	});

	it("waits while the map is open or another request runs", async () => {
		const follower = new LocationFollower();
		autoLocation.suspend();
		expect(await follower.check()).toBe(true);
		autoLocation.resume();
		calls.request.pending = true;
		expect(await follower.check()).toBe(true);
		expect(calls.run).not.toHaveBeenCalled();
	});

	it("does not ask while the app is in the background", async () => {
		calls.hidden = true;
		await new LocationFollower().check();
		expect(calls.run).not.toHaveBeenCalled();
	});
});
