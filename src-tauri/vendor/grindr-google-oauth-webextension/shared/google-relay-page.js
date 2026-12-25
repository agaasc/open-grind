(() => {
	"use strict";

	const RESULT_CHANNEL = "grindr-google-oauth:result";
	const ARMED_KEY = "grindr-google-oauth:armed";
	const ARMED_FOR_MS = 30 * 60 * 1000;

	const relay = window.__grindrGoogleRelay;
	Reflect.deleteProperty(window, "__grindrGoogleRelay");
	if (!relay || window.opener) return;

	const armedFor = () => {
		try {
			return Date.now() - Number(sessionStorage.getItem(ARMED_KEY));
		} catch {
			return Infinity;
		}
	};
	const since = armedFor();
	if (!(since >= 0 && since < ARMED_FOR_MS)) return;

	relay.standIn((result) => {
		window.postMessage(
			{ channel: RESULT_CHANNEL, ...result },
			location.origin,
		);
	});
})();
