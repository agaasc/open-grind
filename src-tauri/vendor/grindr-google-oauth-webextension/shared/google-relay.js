(() => {
	"use strict";

	if (window.__grindrGoogleRelay) return;

	const GOOGLE_ORIGIN = "https://accounts.google.com";
	const CANCELED = "access_denied";
	const MAX_DEPTH = 6;

	const tokenInText = (text) => {
		const match = /access_token["'\s]*[=:]\s*["']?([^"'&\s\\)}\]]+)/i.exec(
			text,
		);
		if (!match) return null;
		try {
			return decodeURIComponent(match[1]);
		} catch {
			return null;
		}
	};

	const findToken = (value, depth) => {
		if (value === null || value === undefined || depth > MAX_DEPTH) {
			return null;
		}
		if (typeof value === "string") {
			if (!value.includes("access_token")) return null;
			const direct = tokenInText(value);
			if (direct) return direct;
			try {
				return findToken(JSON.parse(value), depth + 1);
			} catch {
				return null;
			}
		}
		if (typeof value !== "object") return null;
		if (typeof value.access_token === "string" && value.access_token) {
			return value.access_token;
		}
		for (const key of Object.keys(value)) {
			const found = findToken(value[key], depth + 1);
			if (found) return found;
		}
		return null;
	};

	const mentions = (value, text) => {
		try {
			return Boolean(JSON.stringify(value)?.includes(text));
		} catch {
			return false;
		}
	};

	const resultOf = (data) => {
		const token = findToken(data, 0);
		if (token) return { token };
		if (mentions(data, CANCELED)) return { error: CANCELED };
		return null;
	};

	// Google's last sign-in page hands its result to window.opener, which a
	// tab opened without a popup doesn't have
	const standIn = (deliver) => {
		let settled = false;
		const handle = (data) => {
			if (settled) return;
			const result = resultOf(data);
			if (!result) return;
			settled = true;
			deliver(result);
		};

		const opener = {
			closed: false,
			focus() {},
			blur() {},
			close() {
				this.closed = true;
			},
			postMessage: (data) => handle(data),
		};
		const assignOpener = () => {
			try {
				window.opener = opener;
			} catch {
				return false;
			}
			return window.opener === opener;
		};
		const defineOpener = () => {
			try {
				Object.defineProperty(window, "opener", {
					configurable: true,
					get: () => opener,
					set: () => {},
				});
				return true;
			} catch {
				return false;
			}
		};
		if (!assignOpener()) defineOpener();
		window.addEventListener(
			"message",
			(event) => {
				if (event.origin === GOOGLE_ORIGIN) handle(event.data);
			},
			true,
		);
		return window.opener === opener;
	};

	window.__grindrGoogleRelay = Object.freeze({ resultOf, standIn });
})();
