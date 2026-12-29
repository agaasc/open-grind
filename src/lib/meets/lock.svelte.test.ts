import { flushSync } from "svelte";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { defaultSettings, type LockWhen } from "#lib/private-history/model.ts";
import { PrivateHistoryState } from "#lib/private-history/private-history-state.svelte.ts";
import type { PrivateHistoryStore } from "#lib/private-history/store.ts";
import { MeetsLock } from "./lock.svelte";

const nothing = () => Promise.resolve();
const records = () =>
	Promise.resolve({
		...{ people: [], meetings: [], plans: [], upgraded: [] },
		settings: { ...defaultSettings(), lockWhen },
	});
let lockWhen: LockWhen = "app";
let asked = 0;
let setUp = true;
let answer: () => Promise<void> = nothing;
const faceId = () => {
	asked += 1;
	return answer();
};
const store = {
	state: () => Promise.resolve({ available: true, setUp }),
	unlock: async () => {
		await faceId();
		return records();
	},
	reopen: records,
	confirm: faceId,
	lock: nothing,
	stay: nothing,
	cover: nothing,
	write: nothing,
} as unknown as PrivateHistoryStore;

let history: PrivateHistoryState;
let lock: MeetsLock;
let now = 0;

beforeEach(() => {
	vi.useFakeTimers();
	[lockWhen, asked, setUp, answer, now] = ["app", 0, true, nothing, 0];
	history = new PrivateHistoryState({ store, memory: { on: true } });
	lock = new MeetsLock({ history, now: () => now });
});
afterEach(() => vi.useRealTimers());

it("is locked at the start, although the marks show", async () => {
	await history.showAgain();
	expect([history.open, lock.open]).toEqual([true, false]);
	await Promise.all([lock.unlock(), lock.unlock()]);
	expect([lock.open, asked]).toEqual([true, 1]);
	lock.leftApp();
	expect([lock.open, history.open]).toEqual([false, true]);
});

it("opens without bringing the marks back, and forgets it all again", async () => {
	history = new PrivateHistoryState({ store, memory: { on: false } });
	lock = new MeetsLock({ history });
	await lock.unlock();
	expect([lock.open, history.open]).toEqual([true, false]);
	lock.leftTab();
	expect(lock.open).toBe(true);
	lock.leftApp();
	expect([lock.open, history.loaded]).toEqual([false, false]);
});

it("stays locked when Face ID says no", async () => {
	answer = () => Promise.reject(new Error("no"));
	await expect(lock.unlock()).rejects.toThrow("no");
	expect(lock.open).toBe(false);
	answer = nothing;
	await lock.unlock();
	expect(lock.open).toBe(true);
});

it("begins no journal by a tap on the tab", async () => {
	setUp = false;
	await lock.unlockIfSetUp();
	expect([lock.open, asked, history.phase]).toEqual([false, 0, "new"]);
});

it("locks when the tab is left, if he wants that", async () => {
	lockWhen = "tab";
	await lock.unlock();
	lock.leftTab();
	expect(lock.open).toBe(false);
});

it("locks after some minutes elsewhere, and not while he is there", async () => {
	lockWhen = "min5";
	await lock.unlock();
	lock.leftTab();
	vi.advanceTimersByTime(4 * 60_000);
	lock.cameBack({ toTab: true });
	vi.advanceTimersByTime(20 * 60_000);
	expect(lock.open).toBe(true);
	lock.leftTab();
	vi.advanceTimersByTime(5 * 60_000);
	expect(lock.open).toBe(false);
	// In the background no timer runs, so the clock tells it.
	await lock.unlock();
	lock.leftApp();
	now += 6 * 60_000;
	lock.cameBack({ toTab: true });
	expect(lock.open).toBe(false);
});

it("is locked again after signing out, although the marks come back", async () => {
	await history.showAgain();
	await lock.unlock();
	expect(lock.open).toBe(true);
	history.hide();
	await history.showAgain();
	expect([history.open, lock.open]).toEqual([true, false]);
});

it("tells the page when it is open again after a shake", async () => {
	const seen: boolean[] = [];
	const stop = $effect.root(() => {
		$effect(() => void seen.push(lock.open));
	});
	flushSync();
	await lock.unlock();
	flushSync();
	history.turnOff();
	flushSync();
	await lock.unlock();
	flushSync();
	expect(seen.at(-1)).toBe(true);
	stop();
});

it("locks with a shake, whatever else is chosen", async () => {
	lockWhen = "shake";
	await lock.unlock();
	lock.leftTab();
	lock.leftApp();
	expect(lock.open).toBe(true);
	history.turnOff();
	expect(lock.open).toBe(false);
	await lock.unlock();
	expect([lock.open, history.open]).toEqual([true, false]);
});
