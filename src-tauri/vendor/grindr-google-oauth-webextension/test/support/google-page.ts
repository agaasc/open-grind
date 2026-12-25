import { ARMED_KEY, GOOGLE_PAGE } from "./extension-contract";
import { EXTENSION_ID, type Target, targetFiles } from "./extension-files";
import { pageUi } from "./page-ui";
import { closeWindowOnce, createPageWindow } from "./page-window";
import { extensionNamespace, runScript } from "./script-runner";

export type Reply = unknown | Error | ((message: Message) => unknown);

export type Message = { type?: string; token?: string; error?: string };

export type GooglePageOptions = {
	armedAt?: number | null;
	opener?: object | null;
	replies?: Record<string, Reply>;
};

export const RELAY_ORIGIN = "https://web.grindr.com";

export const openGooglePage = (
	target: Target,
	{ armedAt = null, opener = null, replies = {} }: GooglePageOptions = {},
) => {
	const files = targetFiles(target);
	const window = createPageWindow(GOOGLE_PAGE);
	if (armedAt !== null) {
		window.sessionStorage.setItem(ARMED_KEY, String(armedAt));
	}
	if (opener) {
		Object.defineProperty(window, "opener", {
			configurable: true,
			value: opener,
		});
	}

	const replaced: string[] = [];
	const location = {
		get origin() {
			return window.location.origin;
		},
		get href() {
			return window.location.href;
		},
		replace: (url: string) => replaced.push(url),
	};

	const sent: Message[] = [];
	const extension = { alive: true };
	const api = {
		runtime: {
			get id() {
				return extension.alive ? EXTENSION_ID : undefined;
			},
			getManifest: () => files.manifest,
			sendMessage: async (message: Message) => {
				sent.push(structuredClone(message));
				const reply = replies[message.type ?? ""];
				if (reply instanceof Error) throw reply;
				return typeof reply === "function" ? reply(message) : reply;
			},
		},
	};

	const pageGlobals = {
		window,
		location,
		sessionStorage: window.sessionStorage,
	};
	const isolatedGlobals = {
		...extensionNamespace({ target, api }),
		window,
		document: window.document,
		location,
		sessionStorage: window.sessionStorage,
		getSelection: () => window.getSelection(),
		setTimeout,
		clearTimeout,
	};
	for (const entry of files.manifest.content_scripts ?? []) {
		for (const path of entry.js ?? []) {
			runScript({
				source: files.source(path),
				globals: entry.world === "MAIN" ? pageGlobals : isolatedGlobals,
			});
		}
	}

	const flag = () => window.sessionStorage.getItem(ARMED_KEY);

	return {
		window,
		sent,
		replaced,
		extension,
		flag,
		ui: pageUi(window),
		sentTypes: () => sent.map((message) => message.type),
		googleHandsOver: (data: unknown) =>
			(
				window.opener as {
					postMessage: (data: unknown, origin: string) => void;
				}
			).postMessage(data, RELAY_ORIGIN),
		close: closeWindowOnce(window),
	};
};

export type GooglePage = ReturnType<typeof openGooglePage>;
