import { afterEach, describe, expect, test } from "bun:test";

import { makeAccessToken } from "./support/access-tokens";
import {
	ARMED_FOR_MS,
	GOOGLE_ORIGIN,
	GOOGLE_PAGE,
	RESULT_CHANNEL,
} from "./support/extension-contract";
import {
	BROWSER_TARGETS,
	readRepositoryFile,
	TARGETS,
} from "./support/extension-files";
import { openGooglePage } from "./support/google-page";
import { closeOpenPages, track } from "./support/open-pages";
import { closeWindowOnce, createPageWindow } from "./support/page-window";
import { runScript } from "./support/script-runner";
import { flush } from "./support/waiting";

afterEach(closeOpenPages);

type Result = { token?: string; error?: string } | null;
type Relay = {
	resultOf: (data: unknown) => Result;
	standIn: (deliver: (result: Result) => void) => boolean;
};

const RELAY_SOURCE = readRepositoryFile("shared/google-relay.js");

const loadRelay = () => {
	const window = createPageWindow(GOOGLE_PAGE);
	track({ close: closeWindowOnce(window) });
	const load = () => runScript({ source: RELAY_SOURCE, globals: { window } });
	load();
	const relay = () =>
		(window as unknown as { __grindrGoogleRelay: Relay })
			.__grindrGoogleRelay;
	return { window, relay, load };
};

describe("google-relay.js result parsing", () => {
	const token = makeAccessToken();
	const { relay } = loadRelay();

	for (const [shape, data] of [
		["a token field", { access_token: token }],
		["a nested auth result", { authResult: { access_token: token } }],
		["a JSON string", JSON.stringify({ access_token: token })],
		[
			"JSON nested in a string field",
			{ params: { authResult: JSON.stringify({ access_token: token }) } },
		],
		["a query string", `access_token=${token}&token_type=Bearer`],
		[
			"a percent-encoded token",
			`access_token=${encodeURIComponent(token)}&expires_in=3599`,
		],
	] as const) {
		test(`finds the token in ${shape}`, () => {
			expect(relay().resultOf(data)).toEqual({ token });
		});
	}

	test("reads a refusal as access_denied", () => {
		expect(relay().resultOf({ error: "access_denied" })).toEqual({
			error: "access_denied",
		});
		expect(
			relay().resultOf(
				JSON.stringify({ params: { error: "access_denied" } }),
			),
		).toEqual({ error: "access_denied" });
	});

	test("a token wins over a refusal in the same message", () => {
		expect(
			relay().resultOf({ error: "access_denied", access_token: token }),
		).toEqual({ token });
	});

	test("ignores messages that carry neither", () => {
		const cyclic: Record<string, unknown> = { type: "ping" };
		cyclic.self = cyclic;
		for (const data of [
			null,
			undefined,
			42,
			"",
			"hello",
			{ type: "ping" },
			{ access_token: "" },
			{ error: "popup_closed" },
			cyclic,
		]) {
			expect(relay().resultOf(data)).toBeNull();
		}
	});

	test("gives up on a token nested deeper than six levels", () => {
		let deep: unknown = { access_token: token };
		for (let level = 0; level < 7; level++) deep = { next: deep };
		expect(relay().resultOf(deep)).toBeNull();
	});
});

describe("google-relay.js stand-in", () => {
	test("stands in for a missing opener and delivers the first result only", () => {
		const { window, relay } = loadRelay();
		const delivered: Result[] = [];
		expect(window.opener).toBeNull();
		expect(relay().standIn((result) => delivered.push(result))).toBe(true);
		const opener = window.opener as {
			postMessage: (data: unknown, origin: string) => void;
			close: () => void;
			closed: boolean;
		};
		const first = makeAccessToken();
		opener.postMessage({ type: "ping" }, "https://web.grindr.com");
		opener.postMessage({ access_token: first }, "https://web.grindr.com");
		opener.postMessage({ access_token: makeAccessToken() }, "*");
		expect(delivered).toEqual([{ token: first }]);
		opener.close();
		expect(opener.closed).toBe(true);
	});

	test("takes results posted to the page by Google, not by anyone else", () => {
		const { window, relay } = loadRelay();
		const delivered: Result[] = [];
		relay().standIn((result) => delivered.push(result));
		const post = (origin: string, data: unknown) =>
			window.dispatchEvent(
				new window.MessageEvent("message", { data, origin }),
			);
		post("https://evil.example", { access_token: makeAccessToken() });
		expect(delivered).toEqual([]);
		post(GOOGLE_ORIGIN, { error: "access_denied" });
		expect(delivered).toEqual([{ error: "access_denied" }]);
	});

	test("loading the relay twice keeps the first copy", () => {
		const { relay, load } = loadRelay();
		const first = relay();
		load();
		expect(relay()).toBe(first);
		expect(Object.isFrozen(first)).toBe(true);
	});
});

for (const target of TARGETS) {
	describe(`${target} page-world glue`, () => {
		const channelMessages = (page: ReturnType<typeof openGooglePage>) => {
			const seen: unknown[] = [];
			page.window.addEventListener("message", (event) => {
				const data = (
					event as unknown as { data: { channel?: string } }
				).data;
				if (data?.channel === RESULT_CHANNEL) seen.push(data);
			});
			return seen;
		};

		test("an armed page stands in and posts Google's result on the extension's channel", async () => {
			const page = track(openGooglePage(target, { armedAt: Date.now() }));
			const seen = channelMessages(page);
			const token = makeAccessToken();
			page.googleHandsOver({ authResult: { access_token: token } });
			await flush();
			expect(seen).toEqual([{ channel: RESULT_CHANNEL, token }]);
			expect("__grindrGoogleRelay" in page.window).toBe(false);
		});

		test("a real popup keeps its opener even when armed", () => {
			const opener = { postMessage: () => {} };
			const page = track(
				openGooglePage(target, { armedAt: Date.now(), opener }),
			);
			expect(page.window.opener).toBe(opener);
		});
	});
}

for (const target of BROWSER_TARGETS) {
	describe(`${target} page-world glue, unarmed tabs`, () => {
		test("an unarmed page keeps a missing opener and leaves no global behind", () => {
			const page = track(openGooglePage(target));
			expect(page.window.opener).toBeNull();
			expect("__grindrGoogleRelay" in page.window).toBe(false);
		});

		for (const [label, armedAt] of [
			["an expired", () => Date.now() - ARMED_FOR_MS - 1],
			["a future", () => Date.now() + 60_000],
		] as const) {
			test(`${label} arming flag leaves the opener alone`, () => {
				const page = track(
					openGooglePage(target, { armedAt: armedAt() }),
				);
				expect(page.window.opener).toBeNull();
			});
		}
	});
}

describe("geckoview page-world glue, dedicated session", () => {
	test("every Google page is armed, so the stand-in is there from the first page", () => {
		const page = track(openGooglePage("geckoview"));
		expect(
			typeof (page.window.opener as { postMessage?: unknown })
				?.postMessage,
		).toBe("function");
	});
});
