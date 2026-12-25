export const NATIVE_APP = "grindr_google_oauth";
export const RESULT_CHANNEL = "grindr-google-oauth:result";
export const ARMED_KEY = "grindr-google-oauth:armed";
export const ARMED_FOR_MS = 30 * 60 * 1000;
export const GOOGLE_ORIGIN = "https://accounts.google.com";
export const GOOGLE_PAGE = `${GOOGLE_ORIGIN}/signin/oauth/consent`;
export const RELAY_REDIRECT =
	/^storagerelay:\/\/https\/web\.grindr\.com\?id=auth[1-9]\d{5}$/;

export const TEXT = {
	tokenTitle: "Your Google sign-in token",
	copy: "Copy token",
	copied: "Copied",
	copiedStatus: "Full token copied to your clipboard.",
	copyFailed: "Couldn't reach the clipboard. Tap the token, then copy it.",
	note: "Paste it into Open Grind. Don't share it publicly. The token expires in about an hour.",
	missingTitle: "No token here",
	missingStatus: "Run the sign-in again.",
	noAnswer: "The app didn't answer.",
	refused: "The app didn't accept the token.",
	deliveryFailed: "Couldn't hand the token to the app.",
	extensionGone:
		"The extension was updated or turned off. Start the sign-in again.",
	restartFailed: "Couldn't start the sign-in again.",
	canceled: "Sign-in canceled.",
	startFailed: "Couldn't open Google's sign-in page.",
	signingIn: "Signing in with Google...",
	tryAgain: "Try again",
};
