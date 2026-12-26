let phrases = [
	"Dinner first, then see where it goes",
	"Can you host?",
	"Free tonight, you?",
].map((text, index) => ({ id: `phrase-${index}`, text, type: "user" }));
let next = phrases.length;

/** Null for a request that is about something else. */
export function demoPhrases({
	method,
	rawPath,
	body,
}: {
	method: string;
	rawPath: string;
	body: unknown;
}): object | null {
	if (rawPath === "/v1/chat/phrases") {
		if (method === "GET") return { phrases };
		if (method !== "POST") return null;
		const { text } = body as { text: string };
		const phrase = { id: `phrase-${next++}`, text, type: "user" };
		phrases = [...phrases, phrase];
		return { phrase };
	}
	const prefix = "/v3/me/prefs/phrases/";
	if (method !== "DELETE" || !rawPath.startsWith(prefix)) return null;
	const id = rawPath.slice(prefix.length);
	phrases = phrases.filter((phrase) => phrase.id !== id);
	return {};
}
