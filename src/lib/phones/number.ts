/** Codes with two digits. Besides them there are 1 and 7, all others have three. */
const TWO_DIGITS = new Set(
	"20 27 30 31 32 33 34 36 39 40 41 43 44 45 46 47 48 49 51 52 53 54 55 56 57 58 60 61 62 63 64 65 66 81 82 84 86 90 91 92 93 94 95 98".split(
		" ",
	),
);

const LONGEST = 15;
const SHORTEST = 5;

const digitsOf = (text: string): string => text.replace(/\D/g, "");

export const hasCode = (number: string): boolean => number.startsWith("+");

/** The code of a number that starts with a plus. */
export function codeOf(number: string): string | null {
	if (!hasCode(number)) return null;
	const digits = digitsOf(number);
	if (/^[17]/.test(digits)) return digits.slice(0, 1);
	const two = digits.slice(0, 2);
	return TWO_DIGITS.has(two) ? two : digits.slice(0, 3);
}

/** As it is kept: digits, with a plus before an international code. */
export function cleanNumber(typed: string): string {
	const text = typed.trim();
	// Some write +44 (0)7700, where the 0 is only for calls inside the country.
	const digits = digitsOf(text.replace(/^(\+|00)(.*?)\(0\)/, "$1$2"));
	if (text.startsWith("+")) return `+${digits}`;
	return digits.startsWith("00") ? `+${digits.slice(2)}` : digits;
}

export function isNumber(number: string): boolean {
	const { length } = digitsOf(number);
	return length >= SHORTEST && length <= LONGEST;
}

export const isCode = (code: string): boolean => /^[1-9]\d{0,2}$/.test(code);

/** The 0 at the start is only for calls inside the country, but not in Italy. */
export function withCode({
	number,
	code,
}: {
	number: string;
	code: string;
}): string {
	if (hasCode(number)) return number;
	const digits = digitsOf(number);
	// Written with its code, only the plus was missing.
	if (digits.length >= 11 && digits.startsWith(code)) return `+${digits}`;
	if (code === "7" && digits.length === 11 && digits.startsWith("8"))
		return `+7${digits.slice(1)}`;
	const local = code === "39" ? digits : digits.replace(/^0/, "");
	return `+${code}${local}`;
}

const inGroups = (digits: string): string =>
	digits.replace(/(\d{3})(?=\d{2})/g, "$1 ");

export function showNumber(number: string): string {
	const code = codeOf(number);
	if (code === null) return inGroups(digitsOf(number));
	return `+${code} ${inGroups(digitsOf(number).slice(code.length))}`;
}

/** The same phone, whether it was written with its code or without. */
export const sameNumber = (one: string, other: string): boolean => {
	const [a, b] = [digitsOf(one), digitsOf(other)];
	if (hasCode(one) && hasCode(other)) return a === b;
	const length = 8;
	return a.length >= length && a.slice(-length) === b.slice(-length);
};

const BY_REGION: Record<string, string> = {
	...{ AT: "43", AU: "61", BE: "32", BG: "359", BR: "55", CA: "1" },
	...{ CH: "41", CY: "357", CZ: "420", DE: "49", DK: "45", EE: "372" },
	...{ ES: "34", FI: "358", FR: "33", GB: "44", GR: "30", HR: "385" },
	...{ HU: "36", IE: "353", IL: "972", IT: "39", LT: "370", LU: "352" },
	...{ LV: "371", MT: "356", MX: "52", NL: "31", NO: "47", PL: "48" },
	...{ PT: "351", RO: "40", RS: "381", SE: "46", SI: "386", SK: "421" },
	...{ TR: "90", UA: "380", US: "1" },
};

/** Codes to offer: those of numbers he has already, then that of his phone. */
export function likelyCodes({
	numbers,
	region,
	most = 4,
}: {
	numbers: readonly string[];
	region: string | null;
	most?: number;
}): string[] {
	const counts = new Map<string, number>();
	for (const number of numbers) {
		const code = codeOf(number);
		if (code !== null) counts.set(code, (counts.get(code) ?? 0) + 1);
	}
	const used = [...counts]
		.sort(([, a], [, b]) => b - a)
		.map(([code]) => code);
	const own = BY_REGION[region ?? ""];
	return [...new Set([...used, ...(own === undefined ? [] : [own])])].slice(
		0,
		most,
	);
}
