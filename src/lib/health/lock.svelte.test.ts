import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { HealthLock } from "./lock.svelte";

let when: "tab" | "app" | "min5" = "app";
let now = 0;
const confirm = vi.fn<() => Promise<void>>();
const make = () =>
	new HealthLock({ when: () => when, confirm, now: () => now });

beforeEach(() => {
	vi.useFakeTimers();
	confirm.mockReset().mockResolvedValue(undefined);
	[when, now] = ["app", 0];
});
afterEach(() => vi.useRealTimers());

describe("the lock of the Health tab", () => {
	it("asks once for several taps, and stays locked after a no", async () => {
		const lock = make();
		await Promise.all([lock.unlock(), lock.unlock()]);
		expect(confirm).toHaveBeenCalledOnce();
		expect(lock.open).toBe(true);
		lock.lock();
		confirm.mockRejectedValue(new Error("no"));
		await expect(lock.unlock()).rejects.toThrow();
		expect(lock.open).toBe(false);
	});

	it("locks when he leaves the app, but not when he leaves the tab", async () => {
		const lock = make();
		await lock.unlock();
		lock.leftTab();
		expect(lock.open).toBe(true);
		lock.leftApp();
		expect(lock.open).toBe(false);
	});

	it("waits as long as he chose, also in the background", async () => {
		when = "min5";
		const lock = make();
		await lock.unlock();
		lock.leftApp();
		now = 4 * 60_000;
		lock.cameBack({ toTab: true });
		expect(lock.open).toBe(true);
		lock.leftApp();
		now += 5 * 60_000;
		lock.cameBack({ toTab: true });
		expect(lock.open).toBe(false);
	});
});
