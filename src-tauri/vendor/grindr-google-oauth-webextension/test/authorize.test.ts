import { afterEach, describe, expect, test } from "bun:test";

import { RELAY_REDIRECT, TEXT } from "./support/extension-contract";
import {
	extensionBaseUrl,
	readRepositoryFile,
	targetFiles,
	TARGETS,
} from "./support/extension-files";
import { closeOpenPages, track } from "./support/open-pages";
import { pageUi } from "./support/page-ui";
import { closeWindowOnce, createPageWindow } from "./support/page-window";
import { runScript } from "./support/script-runner";
import { waitFor } from "./support/waiting";

afterEach(closeOpenPages);

type Config = {
	endpoint: string;
	redirectUri: string;
	requestIdDigits: number;
	params: Record<string, string>;
};
type Authorize = {
	authorizeUrl: (config: Config) => string;
	newRequestId: (digits: number) => string;
};

const CONFIG_SOURCE = readRepositoryFile("shared/google-authorize.json");
const config = JSON.parse(CONFIG_SOURCE) as Config;

const loadAuthorize = () => {
	const scope: { __grindrGoogleAuthorize?: Authorize } = {};
	runScript({
		source: readRepositoryFile("shared/google-authorize.js"),
		globals: { globalThis: scope, crypto },
	});
	if (!scope.__grindrGoogleAuthorize) throw new Error("nothing exported");
	return scope.__grindrGoogleAuthorize;
};

describe("google-authorize", () => {
	test("asks Google for Grindr Web's sign-in with a relay back to Grindr Web's origin", () => {
		expect(config.endpoint).toBe(
			"https://accounts.google.com/o/oauth2/v2/auth",
		);
		expect(config.params.client_id).toBe(
			"1036042917246-htcnf9mm3qnis86l47ngp0a9ncqsll7j.apps.googleusercontent.com",
		);
		expect(config.params.response_type).toBe("token");
		expect(config.params.prompt).toBe("select_account");
		expect(config.requestIdDigits).toBe(6);
	});

	test("builds the URL from the settings with a fresh relay request id", () => {
		const authorize = loadAuthorize();
		const url = new URL(authorize.authorizeUrl(config));
		expect(`${url.origin}${url.pathname}`).toBe(config.endpoint);
		expect(
			Object.fromEntries(
				[...url.searchParams].filter(
					([name]) => name !== "redirect_uri",
				),
			),
		).toEqual(config.params);
		expect(url.searchParams.get("redirect_uri")).toMatch(RELAY_REDIRECT);
	});

	test("request ids always have six digits and vary", () => {
		const authorize = loadAuthorize();
		const ids = Array.from({ length: 500 }, () =>
			authorize.newRequestId(6),
		);
		for (const id of ids) expect(id).toMatch(/^[1-9]\d{5}$/);
		expect(new Set(ids).size).toBeGreaterThan(400);
	});
});

for (const target of TARGETS) {
	describe(`${target} start.html`, () => {
		const openStartPage = ({ fetchFails = 0 } = {}) => {
			const files = targetFiles(target);
			const pageUrl = `${extensionBaseUrl(target)}shared/start.html`;
			const window = createPageWindow(pageUrl);
			track({ close: closeWindowOnce(window) });
			const replaced: string[] = [];
			const fetched: string[] = [];
			let failures = fetchFails;
			const scope: Record<string, unknown> = {};
			const globals = {
				window,
				document: window.document,
				location: { replace: (url: string) => replaced.push(url) },
				globalThis: scope,
				crypto,
				fetch: async (url: string) => {
					fetched.push(url);
					if (failures-- > 0) throw new TypeError("NetworkError");
					return { json: async () => JSON.parse(CONFIG_SOURCE) };
				},
				getSelection: () => window.getSelection(),
				setTimeout,
				clearTimeout,
			};
			const scripts = [
				...files
					.source("shared/start.html")
					.matchAll(/<script src="([^"]+)"/g),
			].map(([, src]) => src);
			expect(scripts).toEqual([
				"oauth-ui.js",
				"google-authorize.js",
				"start.js",
			]);
			for (const src of scripts) {
				runScript({ source: files.source(`shared/${src}`), globals });
			}
			return { window, replaced, fetched, ui: pageUi(window) };
		};

		test("goes straight to Google's sign-in page", async () => {
			const page = openStartPage();
			await waitFor(() => page.replaced.length > 0, {
				label: "redirect",
			});
			expect(page.fetched).toEqual(["google-authorize.json"]);
			const url = new URL(page.replaced[0] ?? "");
			expect(`${url.origin}${url.pathname}`).toBe(config.endpoint);
			expect(url.searchParams.get("redirect_uri")).toMatch(
				RELAY_REDIRECT,
			);
		});

		test("offers Try again when the settings don't load, and the retry works", async () => {
			const page = openStartPage({ fetchFails: 1 });
			await waitFor(
				() => page.ui.error.textContent === TEXT.startFailed,
				{ label: "failure" },
			);
			expect(page.ui.button.textContent).toBe(TEXT.tryAgain);
			page.ui.button.click();
			await waitFor(() => page.replaced.length > 0, {
				label: "redirect",
			});
			expect(page.fetched).toHaveLength(2);
		});
	});
}
