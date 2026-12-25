(() => {
	"use strict";

	const api = typeof browser !== "undefined" ? browser : chrome;
	if (
		!globalThis.__grindrGoogleAuthorize &&
		typeof globalThis.importScripts === "function"
	) {
		globalThis.importScripts("google-authorize.js");
	}
	const AUTHORIZE_CONFIG = "shared/google-authorize.json";
	const TOKEN_PAGE = "shared/token.html";
	const NATIVE_APP = "grindr_google_oauth";
	const NATIVE_ACK_TIMEOUT_MS = 10000;
	const NO_ANSWER = "The app didn't answer.";
	const REFUSED = "The app didn't accept the token.";
	const ARMED_KEY = "armedTabs";
	const TOKENS_KEY = "tokens";

	const sessionStore = api.storage?.session ?? null;
	const armedMemory = new Set();
	const tokensMemory = new Map();

	let queue = Promise.resolve();
	const serialize = (task) => {
		const result = queue.then(task, task);
		queue = result.then(
			() => {},
			() => {},
		);
		return result;
	};

	const armed = {
		add(tabId) {
			return serialize(async () => {
				if (!sessionStore) return void armedMemory.add(tabId);
				const { [ARMED_KEY]: ids = [] } =
					await sessionStore.get(ARMED_KEY);
				if (!ids.includes(tabId)) {
					await sessionStore.set({ [ARMED_KEY]: [...ids, tabId] });
				}
			});
		},
		has(tabId) {
			return serialize(async () => {
				if (!sessionStore) return armedMemory.has(tabId);
				const { [ARMED_KEY]: ids = [] } =
					await sessionStore.get(ARMED_KEY);
				return ids.includes(tabId);
			});
		},
		delete(tabId) {
			return serialize(async () => {
				if (!sessionStore) return void armedMemory.delete(tabId);
				const { [ARMED_KEY]: ids = [] } =
					await sessionStore.get(ARMED_KEY);
				await sessionStore.set({
					[ARMED_KEY]: ids.filter((id) => id !== tabId),
				});
			});
		},
	};

	const tokens = {
		put(tabId, token) {
			return serialize(async () => {
				if (!sessionStore) return void tokensMemory.set(tabId, token);
				const { [TOKENS_KEY]: held = {} } =
					await sessionStore.get(TOKENS_KEY);
				await sessionStore.set({
					[TOKENS_KEY]: { ...held, [tabId]: token },
				});
			});
		},
		take(tabId) {
			return serialize(async () => {
				if (!sessionStore) {
					const token = tokensMemory.get(tabId);
					tokensMemory.delete(tabId);
					return token;
				}
				const { [TOKENS_KEY]: held = {} } =
					await sessionStore.get(TOKENS_KEY);
				if (!(tabId in held)) return undefined;
				const { [tabId]: token, ...rest } = held;
				await sessionStore.set({ [TOKENS_KEY]: rest });
				return token;
			});
		},
	};

	let configLoad = null;
	const authorizeConfig = () =>
		(configLoad ??= fetch(api.runtime.getURL(AUTHORIZE_CONFIG))
			.then((response) => response.json())
			.catch((error) => {
				configLoad = null;
				throw error;
			}));

	const signInUrl = async () =>
		globalThis.__grindrGoogleAuthorize.authorizeUrl(
			await authorizeConfig(),
		);

	const isGeckoViewBuiltIn = () =>
		(api.runtime.getManifest().permissions || []).includes(
			"geckoViewAddons",
		);

	const sendToNativeApp = (payload) =>
		new Promise((resolve) => {
			const timer = setTimeout(
				() => resolve({ delivered: false, error: NO_ANSWER }),
				NATIVE_ACK_TIMEOUT_MS,
			);
			const settle = (verdict) => {
				clearTimeout(timer);
				resolve(verdict);
			};
			const refuse = (error) => {
				console.error("[grindr-google-oauth] app refused", error);
				settle({ delivered: false, error: REFUSED });
			};
			try {
				api.runtime
					.sendNativeMessage(NATIVE_APP, payload)
					.then(() => settle({ delivered: true }), refuse);
			} catch (error) {
				refuse(error);
			}
		});

	const openSignInTab = async () => {
		const url = await signInUrl();
		const tab = await api.tabs.create({ url: "about:blank" });
		if (tab?.id === undefined) return;
		await armed.add(tab.id);
		await api.tabs.update(tab.id, { url });
	};

	const handleToken = async (token, tabId) => {
		if (isGeckoViewBuiltIn()) {
			return sendToNativeApp({ type: "token", token });
		}
		if (typeof token !== "string" || !token || tabId === undefined) {
			return { delivered: false, error: REFUSED };
		}
		await tokens.put(tabId, token);
		await armed.delete(tabId);
		await api.tabs.update(tabId, { url: api.runtime.getURL(TOKEN_PAGE) });
		return { delivered: true };
	};

	const restart = async (tabId) => {
		if (tabId !== undefined) await armed.add(tabId);
		return { url: await signInUrl() };
	};

	const handleError = async (error) => {
		console.error("[grindr-google-oauth]", error);
		if (isGeckoViewBuiltIn()) sendToNativeApp({ type: "error", error });
		return {};
	};

	const actionApi = api.action || api.browserAction;
	if (actionApi?.onClicked) {
		actionApi.onClicked.addListener(openSignInTab);
	}

	if (api.tabs?.onRemoved) {
		api.tabs.onRemoved.addListener((tabId) => {
			armed.delete(tabId);
			tokens.take(tabId);
		});
	}

	const respond = (sendResponse, task, fallback) => {
		Promise.resolve()
			.then(task)
			.catch((error) => {
				console.error("[grindr-google-oauth]", error);
				return fallback;
			})
			.then(sendResponse);
		return true;
	};

	api.runtime.onMessage.addListener((message, sender, sendResponse) => {
		const tabId = sender?.tab?.id;
		switch (message?.type) {
			case "ready":
				return respond(
					sendResponse,
					async () => ({
						armed: tabId !== undefined && (await armed.has(tabId)),
					}),
					{ armed: false },
				);
			case "token":
				return respond(
					sendResponse,
					() => handleToken(message.token, tabId),
					{ delivered: false },
				);
			case "take-token":
				return respond(
					sendResponse,
					async () => ({
						token:
							tabId === undefined
								? undefined
								: await tokens.take(tabId),
					}),
					{},
				);
			case "restart":
				return respond(sendResponse, () => restart(tabId), {});
			case "error":
				return respond(
					sendResponse,
					() => handleError(message.error),
					{},
				);
			default:
				return undefined;
		}
	});
})();
