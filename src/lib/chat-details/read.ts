/**
 * What someone says of himself in a chat: position, what he likes, condoms,
 * hosting and so on. It works with lists of general words on this device, and
 * asks nobody. When in doubt it finds nothing.
 */
import { LANGUAGES } from "./words";

export type Said = { mine: boolean; text: string };
export type Found = {
	what:
		| "role"
		| "safe"
		| "tag"
		/** A tag that he does not like. */
		| "not"
		| "health"
		| "hiv"
		| "meet"
		| "height"
		| "weight"
		| "age"
		| "relation"
		| "seeks";
	value: string;
	/** Which of the lines says it. */
	at: number;
	/** Only together with our question before it. */
	answer: boolean;
};

const plain = (s: string) =>
	s
		.normalize("NFD")
		.replace(/\p{M}/gu, "")
		.toLowerCase()
		.replace(/ς/g, "σ")
		.replace(/[’‘`´]/g, "'")
		.replace(/\[[a-z]+\]/g, " _ ")
		.replace(/\s+/g, " ");

const B = "(?<![\\p{L}\\d_])",
	E = "(?![\\p{L}\\d_])";

const all = (key: "me" | "no" | "likes" | "yes" | "nope") =>
	Object.values(LANGUAGES)
		.map((l) => l[key])
		.join("|");
const word = (value: string, what: string) =>
	Object.values(LANGUAGES)
		.flatMap((l) =>
			l.words
				.filter(([w, v]) => w === what && v === value)
				.map(([, , r]) => r),
		)
		.join("|");
const made = new Map<string, RegExp>();
/** Whole words only. Each is made once, as thousands of lines are read. */
function re(words: string, flags = "u"): RegExp {
	const key = `${flags} ${words}`;
	let known = made.get(key);
	if (known === undefined) {
		known = new RegExp(`${B}(?:${words})${E}`, flags);
		made.set(key, known);
	}
	known.lastIndex = 0;
	return known;
}

const one = (w: string) => `(?:${w})`;
const V = one(word("Versatile", "role")),
	T = one(word("Top", "role")),
	O = one(word("Bottom", "role")),
	S = one(word("Side", "role"));
const BARE = one(word("Bareback", "safe")),
	COND = one(word("Condoms", "safe"));
const NO = all("no"),
	YES = re(`^\\W*(?:${all("yes")})`),
	NOPE = re(`^\\W*(?:${all("nope")})`);

/** A line in its parts, and which of them ask something. */
const parts = (t: string) =>
	(
		t
			.replace(/\.{2,}|…/g, " . ")
			.replace(/;\)|:\)|:d/g, " . ")
			.replace(
				/[,，](?!\d)| (?=(?:but|αλλα|and i'?m|my (?:bf|man|partner)|looking for|ψαχν\p{L}*) )/gu,
				" . ",
			)
			.match(/[^.!?;？\n🙂😊😈😏😉😜😅]+[.!?;？]*/gu) ?? []
	)
		.map((p) => ({
			s: p
				.replace(/[-/&+"“”(),:•|]/g, " ")
				.replace(/\s+/g, " ")
				.replace(/[.!?;]+\s*$/, "")
				.trim(),
			ask: /[?;？]/.test(p),
		}))
		.filter(({ s }) => s !== "");

const ROLE = `(?:${V}|${T}|${O})`;
const MORE =
	"lately|recently|these days|nowadays|τελευταια|teleutaia|sto|bit more|more|μορ|μαλλον|mostly|usually|primarily|mainly|generally|better|πιο(?: πολυ)?|περισσοτερο|κυριωσ|συνηθωσ|pio|perissotero|leaning|mest";
const ME =
	"i'?m|i m|im|i am|we'?re|we are|me|ειμαι|εγω|eimai|egw|ego|jag ar|jeg er|er|kanw|kano|κανω|τεινω|i'?d say";
/** Words that may stand around the role when that is all that is said. */
const AROUND =
	"here|guy|man|boy|only|always|just|a|the|an|and|or|also|too|then|haha\\p{L}*|hehe|lol|yeah|yes|yep|but|very|full|total|totally|100%|real|both|lately|now|bro|btw|dude|kinda|really|fully|sub|dom|power|muscle|hung|hairy|horny|open|pretty|switch|fan|side|neg|bb|anal|oral|_|και|κ|εδω|ειμαι|ναι|βασικα|γενικα|αλλα|παντα|μονο|τελευταια|σιγουρα|καθαρα|χαχα\\p{L}*|xaxa|φιλε|φιλαρακι|δυστυχωσ|προσ|το|τοσ|bara|if|fucking|when|it|comes|to|that|sex|in|general|i|say|would|for|most|part|depends|depending|on|the|εξαρταται|αναλογα|\\d+";
/** Someone else, another time, or only a wish. */
const NOTME = re(
	`(?:he|she|his|him|they|you|u|ur|your|you'?re|youre|εισαι|εσυ|σε|αυτοσ|ο αλλοσ|ο δικοσ μου|εχεισ|σασ|ο|τουσ|οι|τη|with|με|used to|was|were|have been|had|ημουν|εκανα|ειχα|looking|look|searching|find|found|need|wanted|want|wanna|ψαχν\\p{L}*|βρ\\p{L}*|θελω|θελ\\p{L}*|soker|like|love|prefer|προτιμω|if you|αν|αμα|would|could|can|happily|album\\p{L}*|αλμπουμ|video\\p{L}*|never|not|dont|don'?t|can'?t|cant|δεν|δε|there|again|εναν|καποιον|some|another|any|many|kings|others?|ex)`,
);

function roleOf(s: string): string | null {
	const has = (w: string) => re(w).test(s);
	const v = has(V),
		top = has(T),
		bot = has(O),
		more = has(MORE);
	if (v && top && bot) return "Versatile";
	if (v && (top || bot)) return top ? "Vers Top" : "Vers Bottom";
	if (v) return "Versatile";
	if (top && bot) return "Versatile";
	if (top || bot)
		return more
			? top
				? "Vers Top"
				: "Vers Bottom"
			: top
				? "Top"
				: "Bottom";
	return null;
}

function role(t: string, asked: boolean): string | null {
	// Two of them, or a wish list, tells nothing about one person.
	const two = (s: string) => !re("i'?m|im|i m|i am|ειμαι").test(s);
	if (
		two(t) &&
		re(
			`(?:1|one|ενασ|ενα) (?:${T}|${O})|εμεισ (?:${T}) (?:και|κ)|we are (?:${T}) (?:and|n|_) (?:${O})|(?:my|the) (?:bf|man|partner|boyfriend) is|${T} or ${O}|${T} η ${O}`,
		).test(t.replace(/[/]/g, " "))
	)
		return null;
	let found: string | null = null;
	for (const { s, ask } of parts(t)) {
		if (ask) continue;
		if (
			!found &&
			re(S).test(s) &&
			!re(
				"side (?:of|by|stuff|quests?|play|chick)|(?:other|one|this|bottom|top|on the) side|sides|not into side|no side",
			).test(s)
		) {
			if (
				re(
					`(?:i'?m|im|i am|ειμαι|mainly|mostly|more) (?:\\p{L}+ )?(?:into )?side`,
				).test(s) ||
				(asked && s.split(" ").length <= 3)
			) {
				if (!re(ROLE).test(s)) {
					found = "Side";
					continue;
				}
			}
		}
		if (!re(ROLE).test(s)) continue;
		// What is left without the role and the small words around it.
		if (
			/^(?:my|your|u|you|he|who|when|if|το|ποιοσ) /.test(s) &&
			!/^you .*i'?m/.test(s)
		)
			continue;
		const rest = s
			.replace(re(`${ROLE}|${MORE}|${ME}|${AROUND}`, "gu"), " ")
			.trim();
		const mine = re(
			`(?:${ME}) (?:(?!not|with|your|you|looking|με|δεν|the one)[\\p{L}_']+ ){0,4}${ROLE}`,
		).exec(s);
		const after = re(
			`^(?:(?:${AROUND}|${MORE}) )*${ROLE} (?:(?:${ROLE}|bb) )?(?:here|her|εδω|guy (?:here|looking)|ειμαι|εγω)`,
		).test(s);
		const alone = rest === "" && (asked || s.split(" ").length <= 7);
		const starts =
			new RegExp(
				`^(?:(?:and|a|full|hung|_|total|the) )*(?:(?:${MORE}) )*${ROLE}(?: ${ROLE}| ειμαι| here| guy| εγω|$)`,
				"u",
			).test(s) && re(ROLE).test(s);
		if (!(mine || after || alone || (starts && s.split(" ").length <= 4)))
			continue;
		if (
			NOTME.test(
				s
					.slice(0, mine ? mine.index + mine[0].length : s.length)
					.replace(re(ME, "gu"), " "),
			) &&
			!alone &&
			!after
		)
			continue;
		if (
			re(
				"top guys|bottoms|tops|there|in the videos?|album\\p{L}*|αλμπουμ|prepped|ready|the one|καυλα|then vers|φαση σου|φαντασιωσ\\p{L}*|αρεσει|own|kanei|να κανει|threesome|sex",
			).test(s)
		)
			continue;
		const value = roleOf(s);
		if (value) found = value;
	}
	return found;
}

function safe(t: string): string | null {
	const s = t;
	// A question of his is no word about himself.
	if (/[?;]/.test(s)) return null;
	if (
		/(?:🚫|⛔|❌|👎)\ufe0f?\s*(?:bb|bare|raw|bareback)|(?:bb|bareback|raw(?: sex)?|bare)\s*:?\s*(?:🚫|⛔|❌|👎)/u.test(
			s,
		)
	)
		return "Condoms";
	if (/(?:bb|bareback|raw)\s*:?\s*(?:✅|👍)/u.test(s)) return "Bareback";
	if (
		re(
			"raw means|not my prefer\\p{L}*|means not|someone|κανω με ολουσ|αλλοι|αλλουσ|σε γκαστρωνουν|others?|did you",
		).test(s)
	)
		return null;
	if (
		re(
			`(?:never|not|don'?t|dont|do not|no|without) (?:\\p{L}+ ){0,2}(?:without|no) (?:a )?(?:${COND})|δε(?:ν)? (?:\\p{L}+ ){0,2}χωρισ (?:\\p{L}+ )?(?:${COND})|ποτε χωρισ`,
		).test(s)
	)
		return "Condoms";
	if (
		re(
			`(?:χωρισ|xoris|xwris|without|utan|no) (?:a |την )?(?:condoms?|καποτα|καποτεσ|προφυλακτικο|προφυλαξη|kapota|profyl\\p{L}*|kondom)`,
		).test(s)
	)
		return "Bareback";
	const bare = re(
		`${BARE}|come inside|cum (?:in|inside) me|χυσ\\p{L}* μεσα (?:μου|μ)`,
	).test(s);
	const noBare =
		re(
			`(?:${NO}|not) (?!only|μονο)(?:\\p{L}+ ){0,5}(?:${BARE})|${BARE} (?:oxi|οχι|no|isn'?t|is not|i blocking|i block)`,
		).test(s) &&
		!re("who does ?n'?t|who doesn'?t|don'?t worry|always").test(s);
	if (re("sometimes safe|have a raw|someone|sober").test(s)) return null;
	if (noBare)
		return re("only|μονο|must|always|παντα|don'?t mind").test(s)
			? null
			: "Condoms";
	const cond =
		re(
			`(?:use|with|only|always|have|play|do|prefer|need|want|με|μονο|παντα|κανω|_|but|yea|yes|fuck) (?:\\p{L}+ ){0,2}(?:${COND})|safe (?:fun|sex|only|safe)|condom i do|(?:${COND}) (?:only|please|i do)|με (?:${COND})`,
		).test(s) &&
		!re(
			"safe (?:trip|flight|journey|travels|home)|seems a safe|don'?t mind condoms|with more safety|are you ok|ετσι",
		).test(s);
	if (bare && cond) return null;
	if (bare)
		return re("breed(?:able)?ed him|bred him|a hot|shame|pity").test(s)
			? null
			: "Bareback";
	return cond ? "Condoms" : null;
}

/** The tags of Grindr, and what says them. */
const TAGS: [string, string][] = [
	[
		"feet",
		"feet|foot|socks|toes|soles|ποδια|πατουσ\\p{L}*|καλτσ\\p{L}*|podia|patous\\p{L}*|kaltses|fotter",
	],
	["pits", "armpits?|pits|μασχαλ\\p{L}*|masxal\\p{L}*|maschal\\p{L}*"],
	["nipples", "nipples?|nippleplay|ρωγ\\p{L}*|rwges|roges"],
	[
		"kissing",
		"kiss|kisses|kissing|making out|φιλια|φιλι|φιλακια|filia|kyssas",
	],
	[
		"cuddling",
		"cuddles?|cuddling|cuddle|αγκαλι\\p{L}*|agkalies|agalies|mysa|mys",
	],
	[
		"rimming",
		"rim|rims|rimming|rimmed|γλειψιμο κωλου|γλυφω (?:κωλ|τρελα κωλ)\\p{L}*|κωλογλειψιμο",
	],
	[
		"oral",
		"oral|blowjobs?|bjs?|sucking|suck|deepthroat|facefuck|face fucking|πιπα|πιπεσ|τσιμπουκ\\p{L}*|στοματικ\\p{L}*|pipa|pipes|tsimpouk\\p{L}*|suga",
	],
	["poppers", "poppers|popers|ποπερσ|ποπερ"],
	[
		"group",
		"groups?|orgy|orgies|gangbang|ομαδικ\\p{L}*|παρτουζ\\p{L}*|γκρουπ|omadik\\p{L}*|partouz\\p{L}*",
	],
	["threesome", "3some|3somes|threesomes?|τριο|τριολετο|trio|trekant"],
	["cumdump", "cum dumps?|cumdump"],
	["ff", "fist|fisting|ff"],
	["bondage", "bondage|bdsm|tied up|rope|δεσιμο|φιμωμα|desimo"],
	["dom", "dom|dominant|κυριαρχ\\p{L}*|kyriarx\\p{L}*"],
	[
		"sub",
		"sub|submissive|υποτακτικοσ|σκλαβ\\p{L}*|υποταγ\\p{L}*|ypotaktikos|sklav\\p{L}*",
	],
	["spit", "spit|spitting|φτυσιμο|φτυσιδια|φτυσ\\p{L}*"],
	["rough", "rough|αγριο|αγρια|σκληρο _|σκληρο σεξ|spanking|choking|agrio"],
	["vanilla", "vanilla|βανιλια"],
	["romantic", "passionate|romantic|sensual|παθοσ|ρομαντικ\\p{L}*"],
	["edging", "edge|edging|edged"],
	["roleplay", "role ?play"],
	["public", "outdoors?|public|cruising|εξω στη φυση"],
	["toys", "toys?|dildos?|παιχνιδια με"],
	["ws", "piss|pissing|watersports|κατουρ\\p{L}*"],
	["massage", "massage|μασαζ|masaz"],
	["leather", "leather|δερματιν\\p{L}*"],
	["anon", "anon|anonymous|blindfold\\p{L}*"],
];
const LIKES = re(
	`${all("likes")}|i'?m (?:a lot )?into|also into|open to|αδυναμια|φετιχ|fetish|kinks?|gustaro`,
);
const TAGNO = `(?:${NO}|hate)`;

const list3 = (names: unknown[]) => names.length >= 3;
function tags(t: string, asked: boolean): { value: string; no: boolean }[] {
	const s = t.replace(/[.…]{2,}/g, ", ");
	const found: { value: string; no: boolean }[] = [];
	const names = TAGS.filter(([, r]) => re(r).test(s));
	if (names.length === 0) return [];
	if (
		re("i thought").test(s) ||
		(/[?;]/.test(s) &&
			re("you|u|σ(?:ου)? αρεσ\\p{L}*").test(s) &&
			!list3(names))
	)
		return [];
	const question = /[?;]\s*\W*$/.test(s) && !asked;
	// A list of several of them is an answer, also without a question.
	const list = names.length >= 3;
	if (
		question &&
		!re("i like|i love|i'?m into|μου αρεσ\\p{L}*|μ αρεσ\\p{L}*").test(s)
	)
		return [];
	if (
		!asked &&
		!list &&
		!LIKES.test(s) &&
		!re(
			"^(?:(?:i'?m|im|i am|ειμαι|kind of|quite|very|also|βασικα|vers) )+(?:sub|dom|vanilla)|bottom here|dom top",
		).test(s)
	)
		return [];
	for (const [value, r] of names) {
		const body =
			re(
				"nice|cute|sexy|great|hot|perfect|ωραι\\p{L}*|τελει\\p{L}*|show me|(?:your|σου|ur)",
			).test(s) && value === "feet";
		if (
			body &&
			!re(
				"into|love|lick|suck|massage|like to|i like|μ(?:ου)? αρεσουν",
			).test(s)
		)
			continue;
		if (
			value === "feet" &&
			re("by foot|με τα ποδια|on foot|λεπτα|minutes|under your").test(s)
		)
			continue;
		if (value === "kissing" && re("say hi|good night").test(s)) continue;
		if (
			value === "oral" &&
			names.length === 1 &&
			!asked &&
			re("would suck|suck my|you suck|suck it").test(s)
		)
			continue;
		if (
			value === "group" &&
			re("whatsapp group|group chat|unnamed group").test(s)
		)
			continue;
		if (
			value === "sub" &&
			re(
				"(?:sub|submissive) (?:bttms?|bottoms?|boys?|men|guys)|οταν ο αλλοσ ειναι υποτακτικοσ|(?:οι|τουσ) υποτακτικ\\p{L}*",
			).test(s)
		) {
			found.push({ value: "dom", no: false });
			continue;
		}
		if (
			re("you'?re a|you are|έχεισ|(?:do|are|would) you|εισαι|εχεισ").test(
				s,
			) &&
			!asked &&
			!list
		)
			continue;
		const no = re(
			`${TAGNO} (?:(?!just|only|but|μονο|αλλα)\\p{L}+,? ){0,3}(?:${r})|(?:${r}) (?:\\p{L}+ ){0,2}(?:δεν|οχι)|(?:${r}) (?:\\p{L}+ ){0,5}(?:δεν μπορω|not my thing|isn'?t my thing)`,
		).test(s);
		found.push({ value, no });
	}
	return found;
}

type Told = [Found["what"], string];

function health(t: string): Told[] {
	const out: Told[] = [],
		s = t;
	const q = /[?;]\s*\W*$/.test(s);
	if (q) return out;
	const mine = re(
		"i|i'?m|im|we|we are|παιρνω|ειμαι|εχω|κανω|also|neg|negative|prep|doxypep|_|on",
	).test(s);
	if (
		!mine ||
		re(
			"if i|would be|will be|next year|someone|degrees|τελειωσε|finished|are u|are you|partner is|ran out|should",
		).test(s)
	)
		return out;
	const noprep = re(
		`(?:${NO}|δεν εχω|should be) (?:\\p{L}+ ){0,2}(?:on )?(?:prep|πρεπ)`,
	).test(s);
	const prep =
		re("prep|πρεπ|pre exposure").test(s) &&
		!noprep &&
		!re("prepared|prep my|prep for|available|common").test(s) &&
		(re(
			"on prep|παιρνω|take prep|taking prep|i use prep|σε prep|σε πρεπ",
		).test(s) ||
			/^\W*(?:and |και |κ )?prep\b/.test(s));
	if (prep) out.push(["health", "PrEP"]);
	if (re("doxypep|doxy pep|doxy").test(s) && !noprep)
		out.push(["health", "DoxyPEP"]);
	if (
		re(
			"undetectable|undetect|u=u|μη ανιχνευσιμ\\p{L}*|(?:οροθετικ\\p{L}*|hiv\\+|poz) (?:\\p{L}+ )*undet\\p{L}*",
		).test(s) &&
		re("i'?m|im|i am|ειμαι|that'?s me").test(s)
	)
		out.push(["hiv", "Positive, undetectable"]);
	else if (
		re("(?:i'?m|im|i am|ειμαι) (?:poz|hiv positive|οροθετικοσ)").test(s)
	)
		out.push(["hiv", "Positive"]);
	else if (
		re("negative|neg|αρνητικοσ").test(s) &&
		!re("negative (?:comment|vibe)").test(s)
	)
		out.push(["hiv", prep ? "Negative, on PrEP" : "Negative"]);
	return out;
}

const HOSTQ = re(
	"host tonight|(?:do|can|could) (?:you|u) (?:usually )?host|u host|you host|εχεισ χωρο|xoro|xwro|host or travel|μενεισ μονοσ|exeis xoro|exeis xwro|kan du ta emot",
);
function place(t: string, asked: boolean): string | null {
	const s = t,
		q = /[?;]\s*\W*$/.test(s);
	if (
		(q && !asked) ||
		re(
			"you can host|host groups|not? home|today|tonight|tomorro\\p{L}*|right now|σημερα|αποψε|αυριο|now",
		).test(s)
	)
		return null;
	if (re("my hotel|hotel room|airbnb|airport").test(s)) return null; // only for now
	if (
		re(
			"(?:can'?t|cant|can‘t|cannot|don'?t|dont|unable to) (?:\\p{L}+ )?host|no place|(?:δεν|δε) εχω χωρο|χωρισ χωρο|den exo xoro|den exw xwro",
		).test(s)
	)
		return "Your place";
	if (
		re(
			"think i can host|board games|when i travel|travel but|(?:δεν|δε|δν|οχι) (?:δεν )?μενω|μονοσ αλλα οχι",
		).test(s)
	)
		return null;
	if (
		re(
			"i (?:can |could |do |prefer to |will )?host|can host|εχω χωρο|exo xoro|exw xwro|i live alone|μενω μονοσ|prefer to host",
		).test(s) &&
		!re(
			"today|tomorrow|tonight|later|αυριο|σημερα|αποψε|μεχρι|απο|today|if|αν",
		).test(s)
	)
		return "My place";
	if (
		re("i (?:can |could )?travel|μετακινουμαι|μπορω να ερθω").test(s) &&
		!re("work|job|days").test(s)
	)
		return "Your place";
	if (asked && YES.test(s)) return "My place";
	if (
		asked &&
		NOPE.test(s) &&
		s.split(" ").length <= 6 &&
		!re("μονοσ|παντα|αλλα").test(s)
	)
		return "Your place";
	return null;
}

function body(t: string, before: string): Told[] {
	const out: Told[] = [],
		s = t;
	const m =
		/(?<!\d)(1[5-9]\d|20\d|1[.,][5-9]\d|2[.,]0\d)(?:\s?(?:cm|εκ|μ|m))?[ ,/|-]+(\d{2,3})(?:\s?(?:kg|κιλα|κ))?[ ,/|-]+(\d{2})(?!\d)/.exec(
			s,
		);
	if (m) {
		const [a, b] = [Number(m[2]), Number(m[3])];
		const h = Number(m[1]!.replace(/[.,]/, ""));
		out.push(["height", `${h}`]);
		const age = /χρ|yo|yrs|years/.test(s) ? b : null;
		if (a >= 45 && a <= 150) out.push(["weight", `${a}`]);
		if (b >= 18 && (age !== null || b <= 80)) out.push(["age", `${b}`]);
	} else {
		const h =
			/(?<!\d)(1[5-9]\d|20\d|1[.,][5-9]\d)\s?(?:cm|εκ|εκατοστα|μετρα|m\b)/.exec(
				s,
			) ??
			(re("height|tall|υψοσ|ποσο ψηλοσ|ypsos").test(before) ||
			re("(?:ειμαι|i'?m) (?:1[5-9]\\d)|1[5-9]\\d ειμαι").test(s)
				? /(?<!\d)(1[5-9]\d|20\d|1[.,][5-9]\d)(?!\d)/.exec(s)
				: null);
		if (h) out.push(["height", h[1]!.replace(/[.,]/, "")]);
		const w = /(?<!\d)(\d{2,3})\s?(?:kg|kgs|κιλα|kila|kilos)/.exec(s);
		if (w && +w[1]! >= 45 && +w[1]! <= 180) out.push(["weight", w[1]!]);
		const a =
			/(?<!\d)(\d{2})\s?(?:yo|y\/o|years old|χρονων|χρονω|ετων|xronon|xronwn|ar gammal)(?!\p{L})/u.exec(
				s,
			) ??
			(re(
				"how old|age|ηλικια|ποσο χρονων|ποσο εισαι|poso xronon|ilikia",
			).test(before) && /[?;]/.test(before)
				? /^\D{0,14}(\d{2})(?!\d|:|\s?(?:min|λεπ))/.exec(s)
				: null);
		if (
			a &&
			+a[1]! >= 18 &&
			+a[1]! <= 80 &&
			!re(
				"ago|πριν|less|under|over|max|prefer|until|up to|πανω|κατω|to|εχω \\d+ χρον\\p{L}*",
			).test(s)
		)
			out.push(["age", a[1]!]);
	}
	return out;
}

function relation(t: string): string | null {
	const s = t;
	if (/[?;]\s*\W*$/.test(s)) return null;
	if (
		re("(?:in an )?open relationship|ανοιχτη σχεση|σε ανοιχτη").test(s) &&
		!re(`(?:${NO})`).test(s)
	)
		return "Open relationship";
	if (
		re(
			"(?:i'?m|im|i am) (?:sm )?single|ελευθεροσ ειμαι|ειμαι ελευθεροσ|ειμαι single|δεν εχω σχεση",
		).test(s)
	)
		return "Single";
	if (re("i'?m married|i am married|ειμαι παντρεμενοσ|my husband").test(s))
		return "Married";
	if (
		re(
			"(?:me|we|i|and|_) (?:and )?my (?:bf|boyfriend|partner)|my (?:bf|boyfriend|partner) (?:is|might|just|and)|ειμαι σε σχεση|εχω σχεση|ο δικοσ μου",
		).test(s) &&
		!re("ex").test(s)
	)
		return "Partnered";
	return null;
}

function seeks(t: string, asked: boolean): string[] {
	const out: string[] = [],
		s = t;
	const looks = re(
		"(?:i'?m|im|i am|we are|also|mostly|just|_|^) ?(?:\\p{L}+ )?looking for|^looking for|ψαχνω|psaxnw|psaxno|soker",
	).test(s);
	if (
		/[?;]/.test(s) ||
		!(looks || (asked && s.split(" ").length <= 8)) ||
		re(
			"not looking|not right now|not really|nothing|don'?t|δεν|tired|he'?s|board",
		).test(s)
	)
		return out;
	if (
		re("dates?|dating|ραντεβου|nice connections?|something more deep").test(
			s,
		) &&
		!re("than dates").test(s)
	)
		out.push("Dates");
	if (
		re("friends?|φιλικα|φιλιεσ|mates|parea|παρεα").test(s) &&
		!re("(?:with|my|a) (?:a |my )?friends?|friend is|με φιλουσ").test(s)
	)
		out.push("Friends");
	if (
		re(
			"fun|hookups?|sex|nsa|fwb|quick(?:ly|ie)?|σεξ|φαση|φασεισ|ξεπετα|fasi|sejs|knull",
		).test(s)
	)
		out.push("Hookups");
	if (re("chats?|κουβεντα|to talk").test(s)) out.push("Chat");
	if (
		re("relationship|σχεση|serious|σοβαρο|ltr|boyfriend").test(s) &&
		!re("open relationship|οχι").test(s)
	)
		out.push("Relationship");
	return out;
}

const ROLEQ = re(
	`role|ρολο\\p{L}*|rolos|(?:${T}|${O}|${V}) (?:or|η|ή|i) |are you (?:a )?(?:${T}|${O}|${V})|εισαι (?:${T}|${O}|${V})|(?:${T}|${O}|${V}) εισαι|what are you$`,
);
const LIKEQ = re(
	"into|do you like|what do you like|kinks?|φετιχ|τι σ(?:ου)? αρεσει|τι γουσταρεισ|αρεσουν|γουσταρεισ|τι ψαχνεισ|fetix|aresei|gillar du",
);
const SAFEQ = re(`${BARE}|${COND}`);
const LOOKQ = re("looking|ψαχνεισ|psaxneis");

const MOST_LETTERS = 600;

/** What he says of himself, with his answers to our questions. */
export function readLine(chat: readonly Said[], at: number): Found[] {
	const found: Found[] = [];
	const line = chat[at];
	// Long texts are pasted, and hardly ever about him.
	if (line === undefined || line.mine || line.text.length > MOST_LETTERS)
		return found;
	const s = plain(line.text);
	const ours = (index: number) => {
		const one = chat[index];
		return one?.mine ? plain(one.text) : null;
	};
	{
		// Our last words before his, as far as he has not answered them.
		let before = "";
		let his = 0;
		for (let i = at - 1; i >= Math.max(0, at - 4); i--) {
			const said = ours(i);
			if (said !== null) before = `${said} ${before}`;
			else if (before !== "") break;
			else if (++his > 1) break;
		}
		const asks = /[?;]/.test(before);
		const last = ours(at - 1) ?? "";
		const add = (what: Found["what"], value: string, answer: boolean) =>
			found.push({ what, value, at, answer });
		// "Vers. You?" answers and asks at once, so the question at its end goes.
		const own =
			s.replace(
				/[,. ]*(?:and |κ |και )?(?:_ )?(?:you|u|hbu|wbu|esy|esu|esi|εσυ|εσενα|du)\s*[?;]*\s*\W*$/u,
				"",
			) || s;
		const roleAsked = asks && ROLEQ.test(before);
		const r = role(own, roleAsked);
		if (r) add("role", r, roleAsked);
		const sf = safe(own);
		if (sf) add("safe", sf, false);
		else if (
			asks &&
			SAFEQ.test(last) &&
			/[?;]/.test(last) &&
			!/\b(?:pics?|busy|tonight|today|not? at)\b|φωτο/.test(own) &&
			own.split(" ").length <= 4 &&
			!/prep/.test(own)
		) {
			const about =
				safe(
					last
						.replace(/[?;]/g, "")
						.replace(/do you|you like|you/g, " "),
				) ?? (re(BARE).test(last) ? "Bareback" : null);
			if (about && YES.test(own)) add("safe", about, true);
			else if (about && NOPE.test(own))
				add(
					"safe",
					about === "Bareback" ? "Condoms" : "Bareback",
					true,
				);
		}
		const likeAsked = asks && LIKEQ.test(before);
		for (const { value, no } of tags(own, likeAsked))
			add(no ? "not" : "tag", value, likeAsked);
		if (
			likeAsked &&
			own.split(" ").length <= 4 &&
			(YES.test(own) || NOPE.test(own))
		)
			for (const [value, r2] of TAGS)
				if (re(r2).test(before))
					add(YES.test(own) ? "tag" : "not", value, true);
		for (const [what, value] of health(own)) add(what, value, false);
		const hostAsked = /[?;]/.test(last) && HOSTQ.test(last);
		const p = place(own, hostAsked);
		if (p) add("meet", p, hostAsked);
		for (const [what, value] of body(own, before)) add(what, value, false);
		const rel = relation(own);
		if (rel) add("relation", rel, false);
		for (const value of seeks(own, /[?;]/.test(last) && LOOKQ.test(last)))
			add("seeks", value, false);
	}
	return found;
}

export const readChat = (chat: readonly Said[]): Found[] =>
	chat.flatMap((_, at) => readLine(chat, at));

/** A polite no, only when it is about us two and not about today. */
const NOTHANKS = re(
	"^\\W*not interested,?(?: sorry| thanks?)?\\W*$|(?:not|isn'?t|aren'?t|don'?t think)(?: \\p{L}+| you'?re){0,5} (?:my type|a match)|don'?t think we'?re a match|not feeling a match|(?:i'?m|im|but|sorry,?) (?:i'?m )?not interested|not into you|not attracted to you|no thanks?,? (?:sorry|not)|for my taste|δεν (?:εισαι|ειστε) (?:ακριβωσ )?(?:ο |του )?(?:τυποσ|τυπου|γουστου) μου|δεν ενδιαφερομαι|δεν νομιζω οτι (?:ενδιαφερομαστε|ταιριαζουμε)|δεν ταιριαζουμε|(?:ευχαριστω|thanks) αλλα οχι|den endiaferomai|inte min typ|inte intresserad",
);
export const saysNo = (text: string): boolean => {
	const s = plain(text);
	return (
		NOTHANKS.test(s) &&
		!re("if|αν|today|σημερα|you not interested|are you").test(s) &&
		!/[?;]/.test(s)
	);
};
