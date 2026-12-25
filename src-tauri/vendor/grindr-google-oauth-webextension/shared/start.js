(() => {
	"use strict";

	const START_FAILED = "Couldn't open Google's sign-in page.";

	const ui = window.__grindrOauthUi;
	const start = async () => {
		ui.setPhase("signing-in");
		try {
			const response = await fetch("google-authorize.json");
			const config = await response.json();
			location.replace(
				globalThis.__grindrGoogleAuthorize.authorizeUrl(config),
			);
		} catch {
			ui.setPhase("failed");
			ui.setError(START_FAILED);
		}
	};

	ui.mount({ onRetry: start });
	start();
})();
