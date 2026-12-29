import { isOriginal } from "#lib/extras/extras.svelte.ts";
import { goto } from "$app/navigation";
import type { Attachment } from "svelte/attachments";

import { playHaptic } from "#lib/haptics.ts";
import { privateHistory } from "./private-history.svelte.ts";

const HOLD_MS = 2000;
/** A finger that keeps still for long drifts more than one thinks. */
const DRIFT_PX = 40;

async function open(): Promise<void> {
	await privateHistory.check().catch((error: unknown) => {
		console.error(error);
	});
	if (["checking", "unavailable"].includes(privateHistory.phase)) return;
	playHaptic("longPress");
	await goto("/settings/app/private");
}

/**
 * Opens the private settings when held. Nothing on the screen tells it.
 * Without `touch-action` iOS takes the drifting finger for a scroll and
 * cancels the hold, so whatever is held must not scroll.
 */
export function holdToOpenPrivate({
	accepts = () => true,
}: {
	accepts?: (target: Element) => boolean;
} = {}): Attachment<HTMLElement> {
	return (node) => {
		let timer: ReturnType<typeof setTimeout> | null = null;
		let from = { x: 0, y: 0 };
		let held = false;

		const stop = () => {
			if (timer !== null) clearTimeout(timer);
			timer = null;
		};
		const start = (event: PointerEvent) => {
			stop();
			held = false;
			if (isOriginal() || !event.isPrimary || event.button !== 0) return;
			if (!(event.target instanceof Element) || !accepts(event.target))
				return;
			from = { x: event.clientX, y: event.clientY };
			timer = setTimeout(() => {
				timer = null;
				held = true;
				void open();
			}, HOLD_MS);
		};
		const move = ({ clientX: x, clientY: y }: PointerEvent) => {
			if (Math.hypot(x - from.x, y - from.y) > DRIFT_PX) stop();
		};
		// Lifting the finger is no tap on what was held.
		const click = (event: MouseEvent) => {
			if (!held) return;
			held = false;
			event.preventDefault();
			event.stopImmediatePropagation();
		};
		const noDrag = (event: Event) => {
			if (!isOriginal()) event.preventDefault();
		};

		const { touchAction } = node.style;
		if (!isOriginal()) node.style.touchAction = "none";
		node.addEventListener("pointerdown", start);
		node.addEventListener("click", click, { capture: true });
		node.addEventListener("dragstart", noDrag);
		window.addEventListener("pointermove", move);
		window.addEventListener("pointerup", stop);
		window.addEventListener("pointercancel", stop);
		return () => {
			stop();
			node.style.touchAction = touchAction;
			node.removeEventListener("pointerdown", start);
			node.removeEventListener("click", click, { capture: true });
			node.removeEventListener("dragstart", noDrag);
			window.removeEventListener("pointermove", move);
			window.removeEventListener("pointerup", stop);
			window.removeEventListener("pointercancel", stop);
		};
	};
}
