import type { CachedMessage } from "#lib/chat-cache/model.ts";

const WITHIN_MS = 15 * 60_000;
const EACH = 2;

/**
 * When each of them last wrote at least two messages within 15 minutes, or
 * null. The messages are newest first.
 */
export function talkedLast(
	messages: readonly Pick<CachedMessage, "at" | "mine" | "reaction">[],
): number | null {
	const written = messages.filter(({ reaction }) => !reaction);
	let end = 0;
	let mine = 0;
	let his = 0;
	for (const [start, { at, mine: isMine }] of written.entries()) {
		// Everything from `start` to before `end` lies within the time.
		while (end < written.length && at - written[end]!.at <= WITHIN_MS) {
			if (written[end]!.mine) mine += 1;
			else his += 1;
			end += 1;
		}
		if (mine >= EACH && his >= EACH) return at;
		if (end <= start) end = start + 1;
		else if (isMine) mine -= 1;
		else his -= 1;
	}
	return null;
}
