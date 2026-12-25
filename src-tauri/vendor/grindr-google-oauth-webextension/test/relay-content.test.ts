import { afterEach, describe, expect, test } from "bun:test";

import { makeAccessToken } from "./support/access-tokens";
import {
	ARMED_FOR_MS,
	RESULT_CHANNEL,
	TEXT,
} from "./support/extension-contract";
import { BROWSER_TARGETS, TARGETS } from "./support/extension-files";
import { type GooglePageOptions, openGooglePage } from "./support/google-page";
import { closeOpenPages, track } from "./support/open-pages";
import { flush, waitFor } from "./support/waiting";

afterEach(closeOpenPages);

const SIGN_IN_AGAIN = "https://accounts.google.com/o/oauth2/v2/auth?again=1";

const freshFlag = (value: string | null) => {
	const since = Date.now() - Number(value);
	return value !== null && since >= 0 && since < ARMED_FOR_MS;
};

for (const target of BROWSER_TARGETS) {
	describe(`${target} content script, arming`, () => {
		test("asks the background and arms the tab when it says so", async () => {
			const page = track(
				openGooglePage(target, { replies: { ready: { armed: true } } }),
			);
			expect(page.sentTypes()).toEqual(["ready"]);
			await waitFor(() => freshFlag(page.flag()), { label: "armed" });
		});

		for (const reply of [{ armed: false }, undefined, new Error("gone")]) {
			test(`stays unarmed on ${JSON.stringify(reply) ?? "no reply"}`, async () => {
				const page = track(
					openGooglePage(target, { replies: { ready: reply } }),
				);
				await flush();
				expect(page.flag()).toBeNull();
			});
		}

		test("ignores a result forged on an unarmed page", async () => {
			const page = track(openGooglePage(target));
			page.window.postMessage(
				{ channel: RESULT_CHANNEL, token: makeAccessToken() },
				page.window.location.origin,
			);
			await flush();
			expect(page.sentTypes()).toEqual(["ready"]);
			expect(page.ui.find("overlay")).toBeNull();
		});
	});
}

describe("geckoview content script, arming", () => {
	test("arms every page at once without asking the background", () => {
		const page = track(openGooglePage("geckoview"));
		expect(page.sentTypes()).toEqual([]);
		expect(freshFlag(page.flag())).toBe(true);
	});
});

for (const target of TARGETS) {
	describe(`${target} content script, results`, () => {
		const armed = (options: GooglePageOptions = {}) =>
			track(openGooglePage(target, { armedAt: Date.now(), ...options }));

		const nonReady = (page: ReturnType<typeof armed>) =>
			page.sent.filter((message) => message.type !== "ready");

		test("hands Google's token to the background once, disarms and shows progress", async () => {
			const token = makeAccessToken();
			const page = armed({ replies: { token: { delivered: true } } });
			page.googleHandsOver({ access_token: token });
			page.window.postMessage(
				{ channel: RESULT_CHANNEL, token: makeAccessToken() },
				page.window.location.origin,
			);
			await waitFor(() => page.ui.find("button"), { label: "overlay" });
			await flush();
			expect(nonReady(page)).toEqual([{ type: "token", token }]);
			expect(page.flag()).toBeNull();
			expect(page.ui.button.textContent).toBe(TEXT.signingIn);
			expect(page.ui.button.disabled).toBe(true);
			expect(page.ui.error.hidden).toBe(true);
		});

		for (const [label, reply, shown] of [
			[
				"a refusal",
				{ delivered: false, error: TEXT.refused },
				TEXT.refused,
			],
			["no verdict", undefined, TEXT.deliveryFailed],
			["a thrown error", new Error("port closed"), "port closed"],
		] as const) {
			test(`shows ${label} with a Try again button`, async () => {
				const page = armed({ replies: { token: reply } });
				page.googleHandsOver({ access_token: makeAccessToken() });
				await waitFor(() => page.ui.find("error")?.textContent, {
					label: "error",
				});
				expect(page.ui.error.textContent).toBe(shown);
				expect(page.ui.button.textContent).toBe(TEXT.tryAgain);
				expect(page.ui.button.disabled).toBe(false);
			});
		}

		test("says the extension is gone when it was turned off mid-sign-in", async () => {
			const page = armed({ replies: { token: new Error("context") } });
			page.extension.alive = false;
			page.googleHandsOver({ access_token: makeAccessToken() });
			await waitFor(() => page.ui.find("error")?.textContent, {
				label: "error",
			});
			expect(page.ui.error.textContent).toBe(TEXT.extensionGone);
		});

		test("Try again rearms the tab and opens a fresh Google sign-in", async () => {
			const page = armed({
				replies: {
					token: { delivered: false },
					restart: { url: SIGN_IN_AGAIN },
				},
			});
			page.googleHandsOver({ access_token: makeAccessToken() });
			await waitFor(() => page.ui.button.textContent === TEXT.tryAgain, {
				label: "try again",
			});
			page.ui.button.click();
			await waitFor(() => page.replaced.length > 0, { label: "restart" });
			expect(page.replaced).toEqual([SIGN_IN_AGAIN]);
			expect(freshFlag(page.flag())).toBe(true);
			expect(nonReady(page).map(({ type }) => type)).toEqual([
				"token",
				"restart",
			]);
		});

		for (const [label, reply, alive, shown] of [
			["an empty restart", {}, true, TEXT.restartFailed],
			["a failed restart", new Error("no"), true, TEXT.restartFailed],
			[
				"a restart after the extension went away",
				new Error("no"),
				false,
				TEXT.extensionGone,
			],
		] as const) {
			test(`${label} keeps Try again on screen`, async () => {
				const page = armed({
					replies: { token: { delivered: false }, restart: reply },
				});
				page.googleHandsOver({ access_token: makeAccessToken() });
				await waitFor(
					() => page.ui.button.textContent === TEXT.tryAgain,
					{ label: "try again" },
				);
				page.extension.alive = alive;
				page.ui.button.click();
				await waitFor(() => page.ui.error.textContent === shown, {
					label: shown,
				});
				expect(page.replaced).toEqual([]);
				expect(page.ui.button.textContent).toBe(TEXT.tryAgain);
			});
		}

		test("a canceled sign-in is shown and reported, and never sends a token", async () => {
			const page = armed();
			page.googleHandsOver({ error: "access_denied" });
			await waitFor(() => page.ui.find("error")?.textContent, {
				label: "error",
			});
			await flush();
			expect(page.ui.error.textContent).toBe(TEXT.canceled);
			expect(nonReady(page)).toEqual([
				{ type: "error", error: TEXT.canceled },
			]);
			expect(page.flag()).toBeNull();
		});

		test("ignores messages on other channels or from other windows", async () => {
			const page = armed();
			page.window.postMessage(
				{ channel: "something-else", token: makeAccessToken() },
				page.window.location.origin,
			);
			page.window.dispatchEvent(
				new page.window.MessageEvent("message", {
					data: { channel: RESULT_CHANNEL, token: makeAccessToken() },
					origin: page.window.location.origin,
				}),
			);
			await flush();
			expect(nonReady(page)).toEqual([]);
			expect(page.ui.find("overlay")).toBeNull();
		});
	});
}
