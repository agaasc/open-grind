(() => {
	"use strict";

	if (globalThis.__grindrGoogleAuthorize) return;

	// Google refuses a storagerelay request id of any other shape
	const newRequestId = (digits) => {
		const floor = 10 ** (digits - 1);
		const [random] = crypto.getRandomValues(new Uint32Array(1));
		return String(floor + (random % (9 * floor)));
	};

	const authorizeUrl = (config) => {
		const url = new URL(config.endpoint);
		for (const [name, value] of Object.entries(config.params)) {
			url.searchParams.set(name, value);
		}
		url.searchParams.set(
			"redirect_uri",
			`${config.redirectUri}${newRequestId(config.requestIdDigits)}`,
		);
		return url.href;
	};

	globalThis.__grindrGoogleAuthorize = Object.freeze({
		authorizeUrl,
		newRequestId,
	});
})();
