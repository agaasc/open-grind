(() => {
	"use strict";

	const api = typeof browser !== "undefined" ? browser : chrome;
	const RESULT_CHANNEL = "grindr-google-oauth:result";
	const ARMED_KEY = "grindr-google-oauth:armed";
	const ARMED_FOR_MS = 30 * 60 * 1000;
	const CANCELED = "access_denied";
	const DELIVERY_FAILED = "Couldn't hand the token to the app.";
	const EXTENSION_GONE =
		"The extension was updated or turned off. Start the sign-in again.";
	const RESTART_FAILED = "Couldn't start the sign-in again.";

	const isGeckoViewBuiltIn = () => {
		try {
			return (api.runtime.getManifest().permissions || []).includes(
				"geckoViewAddons",
			);
		} catch {
			return false;
		}
	};

	const isExtensionAlive = () => {
		try {
			return Boolean(api.runtime?.id);
		} catch {
			return false;
		}
	};

	const sendMessage = (message) => {
		try {
			return Promise.resolve(api.runtime.sendMessage(message));
		} catch (error) {
			return Promise.reject(error);
		}
	};

	const flagIsFresh = () => {
		try {
			const since =
				Date.now() - Number(sessionStorage.getItem(ARMED_KEY));
			return since >= 0 && since < ARMED_FOR_MS;
		} catch {
			return false;
		}
	};

	const attempt = (action) => {
		try {
			action();
			return true;
		} catch {
			return false;
		}
	};

	let armed = isGeckoViewBuiltIn() || flagIsFresh();
	let handled = false;

	const arm = () => {
		armed = true;
		attempt(() => sessionStorage.setItem(ARMED_KEY, String(Date.now())));
	};

	const disarm = () => {
		attempt(() => sessionStorage.removeItem(ARMED_KEY));
	};

	const ui = () => window.__grindrOauthUi;

	const restart = async () => {
		ui().setPhase("signing-in");
		try {
			const { url } = (await sendMessage({ type: "restart" })) ?? {};
			if (!url) throw new Error(RESTART_FAILED);
			arm();
			location.replace(url);
		} catch {
			fail(isExtensionAlive() ? RESTART_FAILED : EXTENSION_GONE);
		}
	};

	const fail = (message) => {
		ui().mount({ onRetry: restart });
		ui().setPhase("failed");
		ui().setError(message);
	};

	const reportError = (error) => {
		sendMessage({ type: "error", error }).catch(() => {});
	};

	const handleToken = async (token) => {
		ui().mount({ onRetry: restart });
		ui().setPhase("signing-in");
		let delivery;
		try {
			delivery = await sendMessage({ type: "token", token });
		} catch (error) {
			fail(
				isExtensionAlive()
					? String(error?.message || error)
					: EXTENSION_GONE,
			);
			return;
		}
		if (!delivery?.delivered) fail(delivery?.error || DELIVERY_FAILED);
	};

	const handleError = (error) => {
		const message =
			error === CANCELED
				? "Sign-in canceled."
				: `Sign-in failed: ${error}`;
		fail(message);
		reportError(message);
	};

	const isResultMessage = (event) =>
		event.source === window &&
		event.origin === location.origin &&
		event.data?.channel === RESULT_CHANNEL;

	window.addEventListener("message", (event) => {
		if (!armed || handled || !isResultMessage(event)) return;
		const { token, error } = event.data;
		if (!token && !error) return;
		handled = true;
		disarm();
		if (token) handleToken(token);
		else handleError(error);
	});

	if (isGeckoViewBuiltIn()) {
		arm();
		return;
	}
	sendMessage({ type: "ready" }).then(
		(reply) => {
			if (reply?.armed && !handled) arm();
		},
		() => {},
	);
})();
