import { flushSync } from "svelte";
import { toast } from "svelte-sonner";

import { t } from "#lib/i18n/index.ts";
import { matchText, searchNeedle } from "#lib/search/match.ts";
import {
	type JumpTarget,
	messageJump,
} from "#lib/search/message-jump.svelte.ts";
import { delay } from "#lib/util/delay.ts";
import type { ConversationState } from "../conversation-state.svelte";

const MOST_PAGES = 60;
const PAGE_GAP_MS = 250;
const BUSY_CHECK_MS = 50;
const SHOWN_MS = 4000;
const HIGHLIGHT = "found-message";

/** Loads a chat back to the message a search found, and shows it. */
export class OpenAtMessage {
	searching = $state(false);
	shownId: string | null = $state(null);
	#cancelled = false;
	#timer: ReturnType<typeof setTimeout> | null = null;

	/** True when the chat opens at a message instead of at its end. */
	async start({
		state,
		scroller,
	}: {
		state: ConversationState;
		scroller: () => HTMLElement | null;
	}): Promise<boolean> {
		const { target } = messageJump;
		if (target?.conversationId !== state.conversationId) return false;
		messageJump.clear(target);
		this.#cancelled = false;
		this.searching = true;
		let found = false;
		try {
			found = await this.#loadBackTo({ state, target });
		} catch (error) {
			console.error("Could not load back to the message", error);
		} finally {
			this.searching = false;
		}
		if (this.#cancelled || state.destroyed) return false;
		if (!found) {
			toast.error(t("added.search.jump.tooFar"));
			return false;
		}
		this.shownId = target.messageId;
		flushSync();
		const row = scroller()?.querySelector<HTMLElement>(
			`[data-message-id="${CSS.escape(target.messageId)}"]`,
		);
		if (!row) return false;
		row.scrollIntoView({ block: "center", behavior: "instant" });
		underline({ row, text: target.text });
		this.#timer = setTimeout(() => this.#unmark(), SHOWN_MS);
		return true;
	}

	/** The reader scrolled or left, so nothing may move the chat anymore. */
	cancel(): void {
		if (this.searching) this.#cancelled = true;
	}

	destroy(): void {
		this.#cancelled = true;
		if (this.#timer !== null) clearTimeout(this.#timer);
		this.#unmark();
	}

	async #loadBackTo({
		state,
		target,
	}: {
		state: ConversationState;
		target: JumpTarget;
	}): Promise<boolean> {
		const loaded = () =>
			state.messages.some(
				({ messageId }) => messageId === target.messageId,
			);
		for (let pages = 0; pages < MOST_PAGES && !loaded(); pages++) {
			while (state.loadingMore && !this.#stopped(state))
				await delay(BUSY_CHECK_MS);
			if (this.#stopped(state) || state.pageKey === null) break;
			if (loaded()) return true;
			const before = state.pageKey;
			await state.loadMore();
			// Unmoved means the request failed, and the app has said so.
			if (state.pageKey === before) break;
			await delay(PAGE_GAP_MS);
		}
		return loaded();
	}

	#stopped(state: ConversationState): boolean {
		return this.#cancelled || state.destroyed;
	}

	#unmark(): void {
		this.shownId = null;
		if (highlightsText()) CSS.highlights.delete(HIGHLIGHT);
	}
}

function highlightsText(): boolean {
	return typeof Highlight !== "undefined" && "highlights" in CSS;
}

function underline({ row, text }: { row: HTMLElement; text: string }): void {
	const needle = searchNeedle(text);
	if (needle === null || !highlightsText()) return;
	const nodes = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
	for (let node = nodes.nextNode(); node; node = nodes.nextNode()) {
		const match = matchText(node.textContent ?? "", needle);
		if (match === null) continue;
		const range = new Range();
		range.setStart(node, match.before.length);
		range.setEnd(node, match.before.length + match.hit.length);
		CSS.highlights.set(HIGHLIGHT, new Highlight(range));
		return;
	}
}
