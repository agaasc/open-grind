// @vitest-environment jsdom

import { beforeEach, expect, it, vi } from "vitest";

const { helperState } = vi.hoisted(() => ({ helperState: vi.fn() }));
vi.mock("#lib/push/helper.ts", () => ({ helperState }));

import { resetPlatform, runningOn } from "#lib/test/platform.ts";
import {
	answeredFastMode,
	asksForFastMode,
	noteFastMode,
} from "./fast-mode-after-switch";

beforeEach(() => {
	localStorage.clear();
	resetPlatform();
	runningOn("ios");
	helperState.mockReset();
});

const leave = async (leaving: number, to: number | null, state: string) => {
	helperState.mockResolvedValue(state);
	await noteFastMode({ leaving, to });
	helperState.mockResolvedValue("off");
};

it("asks once after leaving an account that had it on", async () => {
	await leave(1, 2, "paired");
	expect(await asksForFastMode()).toBe(true);
	answeredFastMode();
	expect(await asksForFastMode()).toBe(false);
});

it("asks again back in the account that had it, although the other had not", async () => {
	await leave(1, 2, "paired");
	answeredFastMode();
	await leave(2, 1, "off");
	expect(await asksForFastMode()).toBe(true);
});

it("stays quiet for those who never used it, or have it already", async () => {
	await leave(1, 2, "off");
	expect(await asksForFastMode()).toBe(false);
	await leave(1, null, "paired");
	helperState.mockResolvedValue("paired");
	expect(await asksForFastMode()).toBe(false);
});
