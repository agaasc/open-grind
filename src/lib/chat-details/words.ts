/**
 * Letters without accents, capitals and the Greek final sigma, as the reader
 * sees them. Parts of regular expressions, several with | between them.
 */

/** One list for each language, so another one is only one more list. */
type Language = {
	me: string;
	no: string;
	likes: string;
	yes: string;
	nope: string;
	words: [what: "role" | "safe", value: string, says: string][];
};

export const LANGUAGES = {
	en: {
		me: "i'?m|im|i am|me",
		no: "not|don'?t|dont|do not|doesn'?t|never|no|without|can'?t|cannot|can‘t|isn'?t|aren'?t|haven'?t",
		likes: "into|i like|i love|love|like|enjoy|prefer|i want|wanna|want|i do|do",
		yes: "yes|yeah|yep|yea|sure|of course|definitely|always|absolutely|yess+|ofc",
		nope: "no|nope|not really|nah|sorry",
		words: [
			["role", "Versatile", "vers|versa|verse|versatile|vera"],
			["role", "Top", "top|topping"],
			["role", "Bottom", "bottom|btm|bttm|bttom|botom|bot|bottoming"],
			["role", "Side", "side"],
			[
				"safe",
				"Bareback",
				"bb|bare|raw|bareback|barebacking|breeding|breed|condomless",
			],
			["safe", "Condoms", "safe|condoms?|protected|protection"],
		],
	},
	el: {
		me: "ειμαι|εγω|κανω|παιζω|ειμαστε",
		no: "δεν|δε|οχι|μην|ποτε|χωρισ",
		likes: "μ(?:ου)? αρεσ\\p{L}*|γουσταρω|γουσταρουμε|θελω|προτιμω|εχω φετιχ|ψηνομαι",
		yes: "ναι|αμε|αμεε*|βεβαια|φυσικα|εννοειται|οκ|παντα|ναι ναι|μεσα",
		nope: "οχι|μπα|δυστυχωσ",
		words: [
			["role", "Versatile", "βερσ|βερσατιλ|παμφαγοσ|και τα δυο|κ τα δυο"],
			["role", "Top", "τοπ|ενεργητικοσ|ενεργ"],
			[
				"role",
				"Bottom",
				"μποτομ|μποττομ|μπτμ|μποτ|βτμ|παθητικοσ|παθητικ|παθητ",
			],
			["role", "Side", "σαιντ"],
			[
				"safe",
				"Bareback",
				"ακαποτο|ακαποτα|γκαστρ\\p{L}*|απροφυλακτο|χωρισ (?:καποτα|προφυλακτικο|προφυλαξη)",
			],
			[
				"safe",
				"Condoms",
				"καποτα|καποτεσ|προφυλακτικο|προφυλαξη|προφυλαξεισ",
			],
		],
	},
	greeklish: {
		me: "eimai|egw|ego|kano|kanw|eimaste|imaste",
		no: "den|de|oxi|ohi|min|pote|xoris|xwris|horis",
		likes: "m(?:ou)? ares\\p{L}*|gustar\\p{L}*|goustar\\p{L}*|thelo|thelw|protim\\p{L}*",
		yes: "nai|ame|vevaia|ennoeitai",
		nope: "oxi|ohi|mpa",
		words: [
			["role", "Bottom", "mpotom|pathitikos|pa8itikos"],
			["role", "Top", "energitikos"],
			["safe", "Bareback", "akapoto|akapota|gkastr\\p{L}*|gastr\\p{L}*"],
			[
				"safe",
				"Condoms",
				"kapota|kapotes|profylaktiko|profilaktiko|profylaksi|profylaxi",
			],
		],
	},
	sv: {
		me: "jag ar|jag|ar",
		no: "inte|ingen|aldrig|utan",
		likes: "gillar|vill|alskar",
		yes: "ja|japp|absolut",
		nope: "nej|tyvarr",
		words: [
			["role", "Top", "aktiv"],
			["role", "Bottom", "passiv"],
			["role", "Versatile", "flexibel"],
			["safe", "Condoms", "skydd|kondom|kondomer|gummi"],
			["safe", "Bareback", "utan (?:skydd|kondom|gummi)"],
		],
	},
} satisfies Record<string, Language>;
