(() => {
	"use strict";

	if (window.__grindrOauthUi) return;

	const COPIED_RESET_MS = 2500;

	let cardEl = null;
	let buttonEl = null;
	let errorEl = null;
	let phase = "signing-in";
	let retry = null;

	const element = (tag, className, text) => {
		const el = document.createElement(tag);
		el.className = className;
		if (text !== undefined) el.textContent = text;
		return el;
	};

	const mount = ({ onRetry = null } = {}) => {
		retry = onRetry;
		if (cardEl?.isConnected) return;
		document.documentElement.classList.add("grindr-oauth-active");

		const overlay = element("div", "grindr-oauth-overlay");
		cardEl = element("div", "grindr-oauth-card");

		buttonEl = element("button", "grindr-oauth-button");
		buttonEl.type = "button";
		buttonEl.addEventListener("click", () => {
			if (phase === "failed" && retry) retry();
		});

		errorEl = element("p", "grindr-oauth-error");
		errorEl.setAttribute("role", "alert");
		errorEl.hidden = true;

		cardEl.append(buttonEl, errorEl);
		overlay.append(cardEl);
		document.documentElement.append(overlay);
		setPhase(phase);
	};

	const setError = (message) => {
		if (!errorEl) return;
		errorEl.textContent = message || "";
		errorEl.hidden = !message;
	};

	const setPhase = (next) => {
		phase = next;
		if (!buttonEl) return;
		if (next === "failed") {
			buttonEl.disabled = false;
			buttonEl.textContent = "Try again";
			buttonEl.focus();
			return;
		}
		setError("");
		buttonEl.disabled = true;
		buttonEl.textContent = "Signing in with Google...";
	};

	const selectContents = (node) => {
		const range = document.createRange();
		range.selectNodeContents(node);
		const selection = getSelection();
		selection.removeAllRanges();
		selection.addRange(range);
	};

	const copyFromSelection = (node) => {
		selectContents(node);
		try {
			return document.execCommand("copy");
		} catch {
			return false;
		}
	};

	const showTokenCard = (children) => {
		if (!cardEl) mount();
		buttonEl = null;
		errorEl = null;
		cardEl.classList.add("grindr-oauth-token-card");
		cardEl.replaceChildren(...children);
	};

	const showMissingToken = () => {
		showTokenCard([
			element("h1", "grindr-oauth-token-title", "No token here"),
			element("p", "grindr-oauth-token-status", "Run the sign-in again."),
		]);
	};

	const showToken = (token, { focus = false } = {}) => {
		if (!token) {
			showMissingToken();
			return;
		}

		const field = element("p", "grindr-oauth-token", token);
		const copyButton = element(
			"button",
			"grindr-oauth-token-copy",
			"Copy token",
		);
		copyButton.type = "button";
		const status = element("p", "grindr-oauth-token-status");
		status.setAttribute("role", "status");
		const note = element("p", "grindr-oauth-token-note");
		note.append(
			"Paste it into ",
			element("strong", "", "Open Grind"),
			". Don't share it publicly. The token expires in about an hour.",
		);

		let resetTimer = 0;

		const onCopied = () => {
			clearTimeout(resetTimer);
			status.classList.remove("is-error");
			copyButton.textContent = "Copied";
			status.textContent = "Full token copied to your clipboard.";
			resetTimer = setTimeout(() => {
				copyButton.textContent = "Copy token";
			}, COPIED_RESET_MS);
		};

		const onCopyFailed = () => {
			clearTimeout(resetTimer);
			copyButton.textContent = "Copy token";
			status.classList.add("is-error");
			status.textContent =
				"Couldn't reach the clipboard. Tap the token, then copy it.";
			selectContents(field);
		};

		const settle = (copied) => (copied ? onCopied() : onCopyFailed());

		copyButton.addEventListener("click", () => {
			if (!navigator.clipboard?.writeText) {
				settle(copyFromSelection(field));
				return;
			}
			navigator.clipboard
				.writeText(token)
				.then(onCopied, () => settle(copyFromSelection(field)));
		});

		showTokenCard([
			element(
				"h1",
				"grindr-oauth-token-title",
				"Your Google sign-in token",
			),
			field,
			copyButton,
			status,
			note,
		]);
		if (focus) copyButton.focus();
		window.addEventListener(
			"pagehide",
			() => {
				clearTimeout(resetTimer);
				showMissingToken();
			},
			{ once: true },
		);
	};

	window.__grindrOauthUi = { mount, setError, setPhase, showToken };
})();
