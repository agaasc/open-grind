import { extra } from "#lib/extras/extras.svelte.ts";
import type { Attachment } from "svelte/attachments";

/** How far outside the scroller a row still counts as near. */
const NEAR = "200% 0px";

type FarRows = {
	add: (row: HTMLElement) => () => void;
};

const byScroller = new WeakMap<Element, FarRows>();

function show(row: HTMLElement): void {
	row.removeAttribute("data-far-row");
	row.style.removeProperty("contain-intrinsic-block-size");
}

/** Keeps the room it takes, to the pixel, so that nothing moves. */
function skip(row: HTMLElement, height: number): void {
	row.style.setProperty("contain-intrinsic-block-size", `${height}px`);
	row.setAttribute("data-far-row", "");
}

/** A row can still change its height just after it came or went. */
const SETTLED_MS = 1000;

function farRowsOf(scroller: Element): FarRows {
	const known = byScroller.get(scroller);
	if (known) return known;
	const rows = new Set<HTMLElement>();
	const away = new Set<HTMLElement>();
	let timer: ReturnType<typeof setTimeout> | undefined;

	const skipSoon = () => {
		clearTimeout(timer);
		timer = setTimeout(() => {
			// All are read before any is changed, for a single layout.
			const measured = [...away]
				.filter((row) => !row.hasAttribute("data-far-row"))
				.map((row) => ({
					row,
					height: row.getBoundingClientRect().height,
				}));
			for (const { row, height } of measured)
				// Without a height it is not on the screen at all.
				if (height > 0) skip(row, height);
		}, SETTLED_MS);
	};

	const intersections = new IntersectionObserver(
		(entries) => {
			for (const { target, isIntersecting } of entries) {
				const row = target as HTMLElement;
				if (isIntersecting) {
					away.delete(row);
					show(row);
				} else away.add(row);
			}
			skipSoon();
		},
		{ root: scroller, rootMargin: NEAR },
	);
	// In another width every row has another height, so all are measured anew.
	let width = scroller.clientWidth;
	const resizes = new ResizeObserver(() => {
		if (scroller.clientWidth === width) return;
		width = scroller.clientWidth;
		for (const row of away) show(row);
		skipSoon();
	});
	resizes.observe(scroller);
	const farRows: FarRows = {
		add: (row) => {
			rows.add(row);
			intersections.observe(row);
			return () => {
				rows.delete(row);
				away.delete(row);
				intersections.unobserve(row);
				if (rows.size > 0) return;
				clearTimeout(timer);
				intersections.disconnect();
				resizes.disconnect();
				byScroller.delete(scroller);
			};
		},
	};
	byScroller.set(scroller, farRows);
	return farRows;
}

/**
 * Leaves out of the drawing what is far off the screen. In a long chat every
 * typed letter drew all its messages again.
 */
export const skipWhenFar =
	(scroller: string): Attachment<HTMLElement> =>
	(row) => {
		const found = extra("typing") ? row.closest(scroller) : null;
		return found === null ? undefined : farRowsOf(found).add(row);
	};
