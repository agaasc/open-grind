import type { CachedMessage } from "#lib/chat-cache/model.ts";
import { cleanNumber, hasCode, sameNumber } from "./number";

export type FoundNumber = {
	number: string;
	/** It says so, or it looks like nothing else. */
	sure: boolean;
	/** The words around it, to recognise it by. */
	quote: string;
	at: number;
};

const WA_LINK =
	/(?:wa\.me\/|api\.whatsapp\.com\/send\/?\?phone=)\+?(\d{8,15})/gi;
const LINK = /\b(?:https?:\/\/|www\.)\S+/gi;
const NUMBER =
	/(?<![\d.,/:-])(?:\+|00)?\(?\d(?:[\s().\-–/]{0,3}\d){6,16}(?![\d]|[.,:]\d)/g;

const CALLS =
	/whats?\s?app|\bwa\b|viber|telegram|signal|\bcall|text me|phone|number|mobile|\btel\b|cell|sms|κινητ|τηλ|νουμερο|αριθμ|παρε|nummer|mobil|\bring\b|numero|numéro|telefon/i;
const OTHER_THINGS =
	/order|booking|\bref\b|reference|iban|account|invoice|ticket|\bcode\b|password|\bpin\b|παραγγελ|κωδικ|κρατησ|bokning|beställ/i;
const DATE =
	/^(?:\d{1,2}[./-]\d{1,2}[./-]\d{2,4}|\d{4}[./-]\d{1,2}[./-]\d{1,2})/;
const INTERNET_ADDRESS = /^\d{1,3}(?:\.\d{1,3}){3}$/;
/** Such as 37.98381 23.72754. */
const COORDINATES = /\d{1,3}\.\d{4,}/;
/** Mobiles in Greece, Sweden, Britain and wherever they start with a 0. */
const MOBILE = /^(?:69\d{8}|0[1-9]\d{7,10})$/;

const plain = (text: string): string =>
	text.normalize("NFD").replace(/\p{M}/gu, "");

const QUOTE_AROUND = 40;

function quoteOf(text: string, from: number, to: number): string {
	const start = Math.max(0, from - QUOTE_AROUND);
	const end = Math.min(text.length, to + QUOTE_AROUND);
	const cut = text.slice(start, end).replace(/\s+/g, " ").trim();
	return `${start > 0 ? "…" : ""}${cut}${end < text.length ? "…" : ""}`;
}

/** The phone numbers in one message. */
export function numbersIn(text: string): Omit<FoundNumber, "at">[] {
	const found: Omit<FoundNumber, "at">[] = [];
	const add = (one: Omit<FoundNumber, "at">) => {
		if (!found.some(({ number }) => sameNumber(number, one.number)))
			found.push(one);
	};
	for (const match of text.matchAll(WA_LINK)) {
		const number = `+${match[1] ?? ""}`;
		add({ number, sure: true, quote: number });
	}
	const words = text.replace(LINK, (link) => " ".repeat(link.length));
	for (const match of words.matchAll(NUMBER)) {
		const [raw] = match;
		if ([DATE, INTERNET_ADDRESS, COORDINATES].some((it) => it.test(raw)))
			continue;
		const number = cleanNumber(raw);
		const { length } = number.replace("+", "");
		if (length > 15 || length < 8) continue;
		const about = plain(words);
		const other = OTHER_THINGS.test(about) && !hasCode(number);
		const says = CALLS.test(about);
		// Short ones are too often something else.
		if (!hasCode(number) && !says && !MOBILE.test(number) && length < 10)
			continue;
		const from = match.index;
		add({
			number,
			sure: !other && (hasCode(number) || says || MOBILE.test(number)),
			quote: quoteOf(text, from, from + raw.length),
		});
	}
	return found;
}

/** What he sent, newest first. Our own numbers are not his. */
export function numbersFrom(
	messages: readonly Pick<CachedMessage, "at" | "mine" | "text">[],
): FoundNumber[] {
	const found: FoundNumber[] = [];
	for (const { at, mine, text } of messages) {
		if (mine || text === null || !/\d/.test(text)) continue;
		for (const one of numbersIn(text)) {
			const index = found.findIndex(({ number }) =>
				sameNumber(number, one.number),
			);
			const known = found[index];
			if (known === undefined) found.push({ ...one, at });
			else {
				// Once with its code is enough to know the code.
				const better = hasCode(one.number) && !hasCode(known.number);
				found[index] = {
					...known,
					number: better ? one.number : known.number,
					sure: known.sure || one.sure,
				};
			}
		}
	}
	return found.sort((a, b) => Number(b.sure) - Number(a.sure) || b.at - a.at);
}
