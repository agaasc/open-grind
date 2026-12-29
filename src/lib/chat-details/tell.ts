import type { CachedChat } from "#lib/chat-cache/model.ts";
import { Bits } from "#lib/util/unhurried.ts";
import type { Said } from "./read";
import type { Told } from "./suggest";

export type Telling = {
	/** Oldest first. */
	told: readonly Told[];
	/** The message in which he said that he is not interested. */
	saidNo: string | null;
};

/** Later than that they went on talking after all. */
const LINES_AFTER_NO = 8;

/** Reads what one person wrote, a few lines at a time. */
export async function tellingOf(
	chats: readonly Pick<CachedChat, "messages">[],
	bits = new Bits(),
): Promise<Telling> {
	// Its many rules are only made when there is something to read.
	const { readLine, saysNo } = await import("./read");
	const told: Told[] = [];
	let saidNo: { said: string; when: number } | null = null;
	for (const { messages } of chats) {
		const lines: (Said & { when: number })[] = messages
			.flatMap(({ text, mine, at }) =>
				text === null || text === "" ? [] : [{ text, mine, when: at }],
			)
			.reverse();
		for (const [at, { text, mine, when }] of lines.entries()) {
			if (mine) continue;
			const before = lines[at - 1];
			for (const { what, value, answer } of readLine(lines, at))
				told.push({
					...{ what, value, said: text, when },
					question: answer && before?.mine ? before.text : null,
				});
			if (
				lines.length - at <= LINES_AFTER_NO &&
				when > (saidNo?.when ?? 0) &&
				saysNo(text)
			)
				saidNo = { said: text, when };
			await bits.rest();
		}
	}
	return {
		told: told.sort((a, b) => a.when - b.when),
		saidNo: saidNo?.said ?? null,
	};
}
