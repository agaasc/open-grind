(() => {
	"use strict";

	const api = typeof browser !== "undefined" ? browser : chrome;

	const decode = (value) => {
		try {
			return decodeURIComponent(value);
		} catch {
			return "";
		}
	};

	const takeFromBackground = async () => {
		try {
			const reply = await api.runtime.sendMessage({ type: "take-token" });
			return typeof reply?.token === "string" ? reply.token : "";
		} catch {
			return "";
		}
	};

	const fromHash = decode(location.hash.slice(1));
	if (location.hash) {
		try {
			history.replaceState(null, "", location.pathname);
		} catch {
			location.hash = "";
		}
	}

	if (fromHash) {
		window.__grindrOauthUi.showToken(fromHash);
		return;
	}
	takeFromBackground().then((token) =>
		window.__grindrOauthUi.showToken(token),
	);
})();
