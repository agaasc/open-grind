import { beforeEach, expect, it, vi } from "vitest";

import { PrivateHistoryError } from "#lib/private-history/store.ts";
import { PhotoLook } from "./look.svelte.ts";

const toasts = vi.hoisted(() => ({ error: vi.fn() }));
vi.mock("svelte-sonner", () => ({ toast: toasts }));

let hidden = false;
beforeEach(() => {
	hidden = false;
	toasts.error.mockClear();
	vi.spyOn(document, "visibilityState", "get").mockImplementation(() =>
		hidden ? "hidden" : "visible",
	);
});
const leave = () => {
	hidden = true;
	document.dispatchEvent(new Event("visibilitychange"));
};

it("shows them only after a yes, and asks once for two taps", async () => {
	const confirm = vi.fn(() => Promise.resolve());
	const look = new PhotoLook(confirm);
	expect(look.clear).toBe(false);
	expect(await Promise.all([look.show(), look.show()])).toEqual([true, true]);
	expect(look.clear).toBe(true);
	expect(confirm).toHaveBeenCalledTimes(1);
});

it("asks again every time they were blurred, and blurs once the app is left", async () => {
	const confirm = vi.fn(() => Promise.resolve());
	const look = new PhotoLook(confirm);
	await look.show();
	leave();
	expect(look.clear).toBe(false);
	hidden = false;
	await look.show();
	look.blur();
	expect(look.clear).toBe(false);
	await look.show();
	expect(confirm).toHaveBeenCalledTimes(3);
});

it("stays blurred without a yes, and opens nothing", async () => {
	const look = new PhotoLook(() =>
		Promise.reject(new PrivateHistoryError("cancelled")),
	);
	const open = vi.fn();
	look.whenClear(open);
	expect(await look.show()).toBe(false);
	expect(look.clear).toBe(false);
	expect(open).not.toHaveBeenCalled();
	expect(toasts.error).not.toHaveBeenCalled();
});

it("stays blurred when the app was left while it asked", async () => {
	let answer = () => {};
	const look = new PhotoLook(
		() => new Promise<void>((resolve) => (answer = resolve)),
	);
	const shown = look.show();
	leave();
	answer();
	expect(await shown).toBe(false);
	expect(look.clear).toBe(false);
});
