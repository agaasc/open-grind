/** The page can not take a letter in while it works, so work comes in bits. */
const BIT_MS = 8;
const TYPING_BIT_MS = 3;
const TYPING_REST_MS = 25;
/** This long after a letter another one may come. */
const STILL_TYPING_MS = 1500;
const LOOK_AGAIN_MS = 250;
/** Someone who types for this long does not keep the rest from being done. */
const MOST_WAIT_MS = 60_000;

let typedAt = Number.NEGATIVE_INFINITY;
if (typeof document !== "undefined")
	for (const type of ["keydown", "beforeinput", "input"])
		document.addEventListener(
			type,
			() => {
				typedAt = performance.now();
			},
			{ capture: true, passive: true },
		);

const pause = (ms: number) =>
	new Promise<void>((resolve) => setTimeout(resolve, ms));

export const isTyping = (): boolean =>
	performance.now() - typedAt < STILL_TYPING_MS;

/** Behind other apps nobody waits, and iOS lets timers go slowly there. */
const nobodyLooks = (): boolean =>
	typeof document !== "undefined" && document.visibilityState === "hidden";

/** For what can as well be done a moment later. */
export async function whenNotTyping(): Promise<void> {
	const from = performance.now();
	while (
		isTyping() &&
		!nobodyLooks() &&
		performance.now() - from < MOST_WAIT_MS
	)
		await pause(LOOK_AGAIN_MS);
}

/** Lets the page breathe whenever it has worked for long enough. */
export class Bits {
	#from = performance.now();

	async rest(): Promise<void> {
		const typing = isTyping();
		const worked = performance.now() - this.#from;
		if (worked < (typing ? TYPING_BIT_MS : BIT_MS) || nobodyLooks()) return;
		await pause(typing ? TYPING_REST_MS : 0);
		this.#from = performance.now();
	}
}

const NEW_LINE = 10;

/**
 * Reads a long list of records, a few at a time. The app writes each one on a
 * line of its own. A list on a single line is read at once.
 */
export async function readBitByBit(
	answer: ArrayBuffer | readonly number[],
	read: (record: unknown) => void,
): Promise<void> {
	const bytes = new Uint8Array(answer);
	const decoder = new TextDecoder();
	const bits = new Bits();
	const end = bytes.lastIndexOf("]".charCodeAt(0));
	let from = bytes.indexOf("[".charCodeAt(0)) + 1;
	while (from < end) {
		const line = bytes.indexOf(NEW_LINE, from);
		const to = line === -1 || line > end ? end : line;
		const text = decoder.decode(bytes.subarray(from, to)).trim();
		const records = JSON.parse(
			`[${text.endsWith(",") ? text.slice(0, -1) : text}]`,
		) as unknown[];
		for (const record of records) {
			read(record);
			await bits.rest();
		}
		from = to + 1;
	}
}
