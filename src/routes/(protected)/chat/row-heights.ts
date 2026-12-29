import type { Attachment } from "svelte/attachments";

/**
 * How tall every row last was. A row with a city can be taller than the rest,
 * so a list that opens again must keep its room, or it lands on other rows.
 */
const heights = new Map<string, number>();
const watched = new WeakMap<Element, string>();
let sizes: ResizeObserver | null = null;

function noteHeights(entries: ResizeObserverEntry[]): void {
	for (const { target, borderBoxSize } of entries) {
		const conversationId = watched.get(target);
		const height = borderBoxSize[0]?.blockSize ?? 0;
		// Without a height it is not on the screen at all.
		if (conversationId !== undefined && height > 0)
			heights.set(conversationId, height);
	}
}

export const lastRowHeight = (conversationId: string): number | null =>
	heights.get(conversationId) ?? null;

export const rememberRowHeight =
	(conversationId: string): Attachment<HTMLElement> =>
	(row) => {
		sizes ??= new ResizeObserver(noteHeights);
		const observer = sizes;
		watched.set(row, conversationId);
		observer.observe(row);
		return () => observer.unobserve(row);
	};
