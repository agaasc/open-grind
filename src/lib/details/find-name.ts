import type { CachedMessage } from "#lib/chat-cache/model.ts";
import { fold } from "#lib/search/match.ts";
import { firstName } from "./first-names";
import { MAX_NAME } from "./model";

export type FoundName = { name: string; sure: boolean };

const WORD = /[\p{L}\p{M}]+(?:-[\p{L}\p{M}]+)*/gu;

/** What comes right before a name and nothing else. */
const NAMED =
	/(?:name(?:['’]?s| is|:)?|called|call me|(?:με|τον|σε) λενε|λεγομαι|ονομα(?: (?:μου|του))?(?: ειναι|:)?|(?:me|ton) lene|onoma(?: (?:mou|tou))?(?: einai|:)?|heter|ich heiss?e|ich heiße|(?:me|se) llam[ao]|m['’]appelle|(?:mi|si) chiam[ao])\s*$/u;
/** Before a name, and before a lot of other words. */
const PERHAPS_NAMED =
	/(?:\bi['’]?m|\bi am|\bthis is|\bit['’]?s|ειμαι ο|\beimai o|\bich bin|\bsoy|\bsono|\bje suis|\bjag ar)\s*$/u;
/** Then it is someone he knows. */
const SOMEONE_ELSE =
	/(?:\b(?:with|friends?|brother|ex|boyfriend|partner|husband|cousin|of|knows|like|med|van|kompis|bror)|(?:^|\s)(?:με (?:τον|τη|την)|φιλος|αδερφος|φιλος του|με))\s*$/u;
const JOINED = /(?:\band|\boch|\sκαι|&|\+|\/)\s*$/u;
const PLACE =
	/(?:\b(?:from|in|at|to|near|st|saint|fran|till|aus|de|apo|sto|stin)|(?:^|\s)(?:απο|στο|στον|στη|στην|αγιος|αγιου))\s*$/u;
const ASKS_NAME =
	/\bname\b|ονομα|λενε|\blene\b|onoma|heter|heiss?t|llamas|appelles?|chiami/u;

/** Says nothing about him. */
const FILLER = new Set(
	`the and for with from has his her him you your our not but was are who
	met very this that have had will then than they them their into out all
	just only also after before when what where about lives likes knows said
	και του τον την της στο στη στην στον απο για που ειναι εχει δεν θελει
	och med som han var den det ett fran inte har for att pa av`
		.trim()
		.split(/\s+/),
);

/** Many scripts have no capitals, so there every word counts as one. */
const capital = (word: string): boolean =>
	/^\p{Lu}/u.test(word) || word.toLowerCase() === word.toUpperCase();
const asName = (word: string): string =>
	(word.charAt(0).toLocaleUpperCase() + word.slice(1)).slice(0, MAX_NAME);

type Word = { word: string; before: string; after: string };

function* wordsOf(text: string): Generator<Word> {
	for (const match of text.matchAll(WORD))
		yield {
			word: match[0],
			before: fold(
				text.slice(Math.max(0, match.index - 40), match.index),
			),
			after: text.slice(match.index + match[0].length),
		};
}

/** What could be his name in our note about him, the likely ones first. */
export function namesInNote(note: string): FoundName[] {
	const found: (FoundName & { weight: number })[] = [];
	for (const { word, before, after } of wordsOf(note)) {
		if (word.length < 2) continue;
		const known = firstName(word);
		const first = before.trim() === "";
		let weight = 0;
		if (NAMED.test(before) && (known !== null || capital(word))) weight = 4;
		else if (PLACE.test(before)) continue;
		else if (known !== null) {
			// “Will call him” begins with a name that is none.
			const other =
				known.ambiguous &&
				(!capital(word) || (first && /^\s+\p{Ll}/u.test(after)));
			if (JOINED.test(before)) weight = found.at(-1)?.weight ?? 1;
			else if (SOMEONE_ELSE.test(before)) weight = 1;
			else weight = other || known.weak ? 1 : 3;
		} else if (
			first &&
			capital(word) &&
			/^\s*(?:$|[,.:;/\n(\d-])/u.test(after) &&
			!FILLER.has(fold(word))
		)
			weight = 1;
		if (weight === 0) continue;
		const name = asName(known?.name ?? word);
		if (!found.some((one) => fold(one.name) === fold(name)))
			found.push({ name, weight, sure: weight > 1 });
	}
	found.sort((a, b) => b.weight - a.weight);
	const [best, next] = found;
	// Two that are as likely as each other.
	if (best !== undefined && best.weight === next?.weight) best.sure = false;
	return found.map(({ name, sure }, index) => ({
		name,
		sure: sure && index === 0,
	}));
}

const MOST_WORDS = 12;

/** The rest of the note, to choose from when nothing was found. */
export function otherWords(
	note: string,
	names: readonly FoundName[],
): string[] {
	const taken = new Set(names.map(({ name }) => fold(name)));
	const words: string[] = [];
	for (const { word } of wordsOf(note)) {
		const folded = fold(word);
		if (word.length < 3 || taken.has(folded) || FILLER.has(folded))
			continue;
		taken.add(folded);
		words.push(word);
		if (words.length === MOST_WORDS) break;
	}
	return words;
}

const FEW_WORDS = 3;

/** The name he wrote himself, from the newest message that has one. */
export function nameInChat(
	messages: readonly Pick<CachedMessage, "at" | "mine" | "text">[],
): string | null {
	const told = messages
		.filter(({ text }) => text !== null)
		.toSorted((a, b) => a.at - b.at);
	for (let index = told.length - 1; index >= 0; index--) {
		const { mine, text } = told[index]!;
		if (mine || text === null) continue;
		const words = [...wordsOf(text)];
		for (const { word, before } of words) {
			const known = firstName(word);
			if (
				/(?:^|\W)(?:my name|με λενε|με λεν|λεγομαι|ονομα μου|me lene|jag heter|ich heiss?e|ich heiße|me llamo|m['’]appelle|mi chiamo|call me)/u.test(
					before,
				) &&
				NAMED.test(before) &&
				(known !== null || capital(word))
			)
				return asName(known?.name ?? word);
			if (
				known !== null &&
				PERHAPS_NAMED.test(before) &&
				(capital(word) || !known.ambiguous) &&
				!known.weak
			)
				return asName(known.name);
		}
		if (words.length > FEW_WORDS) continue;
		const asked = told
			.slice(Math.max(0, index - 3), index)
			.some((one) => one.mine && ASKS_NAME.test(fold(one.text ?? "")));
		if (!asked) continue;
		for (const { word } of words) {
			const known = firstName(word);
			if (known !== null) return asName(known.name);
		}
	}
	return null;
}

/** What people call themselves there that is no name. */
const PROFILE_WORDS = new Set(
	`top bottom vers versatile versa side masc masculine manly fem femme hung
	bear cub otter daddy dad discreet discrete anon anonymous active act
	passive pass raw bare bareback bb safe hot fun horny gay bi bisexual bicurious
	curious straight str8 guy boy man men male lad dude twink twunk jock muscle
	muscular athletic gym fit fitness slim tall short big thick hairy smooth
	young mature older married single couple open partnered sub dom submissive
	dominant master slave pig pup kink kinky fetish leather rubber feet
	hello hey hi hola ciao welcome now today tonight late here near visiting
	visitor tourist traveler traveller travel looking host hosting hotel
	chill chat dates date friends relationship love lover kiss kisses cuddle
	cuddles massage nsa fwb ons party sober clean new local nice good cool sexy
	cute handsome hunk hunky stud beast wolf fox tiger lion king prince sir
	military army cop doctor teacher student trans tv cd bdsm dick cock ass
	oral anal suck sucker rimming greek turkish arab latin latino asian black
	white italian french german swedish spanish english brazilian russian
	athens athina thessaloniki kypseli stockholm malmo goteborg london berlin
	ενεργητικος παθητικος αρρενωπος διακριτικος βερς αντρας αγορι μονο τωρα
	σημερα αθηνα θεσσαλονικη παντρεμενος energitikos pathitikos arrenopos
	diakritikos mono tora simera kile snygg diskret aktiv passiv bara idag nu
	hoy ahora activo pasivo discreto solo hombre chico attivo passivo
	suche heute mann jetzt actif passif homme`
		.trim()
		.split(/\s+/)
		.map(fold),
);

/** The name in what he calls himself, as in “Nikos 28”, or in his own text. */
export function nameInProfile({
	displayName,
	about,
}: {
	displayName: string | null;
	about: string | null;
}): FoundName | null {
	const apart = (displayName ?? "")
		.replace(/(\p{Ll})(?=\p{Lu})/gu, "$1 ")
		// Many write themselves small.
		.replace(/\p{L}/u, (letter) => letter.toLocaleUpperCase());
	const called = namesInNote(apart).filter(
		({ name }) => !PROFILE_WORDS.has(fold(name)),
	);
	const sure = called.find((one) => one.sure);
	if (sure !== undefined) return sure;
	const told = nameInChat([{ at: 0, mine: false, text: about ?? "" }]);
	return told === null ? (called[0] ?? null) : { name: told, sure: true };
}
