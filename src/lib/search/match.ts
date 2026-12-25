export type TextMatch = { before: string; hit: string; after: string };

const MIN_QUERY_LENGTH = 2;
const SNIPPET_LEAD = 32;

/** Ignores capitals and accents, so “jose” finds “José”. */
export function fold(text: string): string {
	return text
		.normalize("NFD")
		.replace(/\p{M}/gu, "")
		.toLowerCase()
		.replaceAll("ς", "σ");
}

/** What to look for, or null while there is too little of it. */
export function searchNeedle(query: string): string | null {
	const needle = fold(query.trim());
	return [...needle].length < MIN_QUERY_LENGTH ? null : needle;
}

export function matchText(text: string, needle: string): TextMatch | null {
	if (!fold(text).includes(needle)) return null;
	// Folding can change the length, so walk the text to find the original part.
	const folded: { at: number; end: number }[] = [];
	let joined = "";
	let at = 0;
	for (const character of text) {
		const end = at + character.length;
		for (const unit of fold(character).split("")) {
			joined += unit;
			folded.push({ at, end });
		}
		at = end;
	}
	const start = joined.indexOf(needle);
	const first = folded[start];
	const last = folded[start + needle.length - 1];
	if (first === undefined || last === undefined) return null;
	// An accent typed as a character of its own belongs to the letter before.
	const accents = /^\p{M}*/u.exec(text.slice(last.end))?.[0] ?? "";
	const end = last.end + accents.length;
	return {
		before: text.slice(0, first.at),
		hit: text.slice(first.at, end),
		after: text.slice(end),
	};
}

/** Cuts a long lead, so the match shows in a row of two lines. */
export function snippet(match: TextMatch): TextMatch {
	const before = match.before.replace(/\s+/g, " ");
	if (before.length <= SNIPPET_LEAD) return { ...match, before };
	const lead = before.slice(-SNIPPET_LEAD);
	const word = lead.indexOf(" ");
	return { ...match, before: `…${lead.slice(word < 0 ? 0 : word + 1)}` };
}
