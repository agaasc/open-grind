/**
 * When a chat says that they meet, and that both want it. Lists of words on
 * this device, as those of the details from chats. When in doubt, nothing.
 */
import { atMinutes, type WhenChoice, whenFor } from "./plans.ts";

const plain = (text: string) =>
	text
		.normalize("NFD")
		.replace(/\p{M}/gu, "")
		.toLowerCase()
		.replace(/ς/g, "σ")
		.replace(/[’‘`´]/g, "'")
		.replace(/\s+/g, " ");

const BEFORE = "(?<![\\p{L}\\d])";
const AFTER = "(?![\\p{L}\\d])";
const words = (list: string, flags = "u") =>
	new RegExp(`${BEFORE}(?:${list})${AFTER}`, flags);

const TONIGHT = words(
	"tonight|tonite|this evening|this afternoon|later today|today|2nite|αποψε|σημερα|το βραδυ|το απογευμα|apopse|simera|to vradi|to vrady|ikvall|i kvall|idag|i dag",
);
const TOMORROW = words(
	"tomorrow|tmrw?|tmw|2morrow|αυριο|avrio|imorgon|i morgon",
);
const WEEKEND = words(
	"(?:this|the|next)? ?weekend|σ/?κ|σαββατοκυριακο|savvatokyriako|sabbatokyriako|i helgen|helgen",
);
const NOW = words(
	"(?:come|free|meet|available|over) (?:right )?now|ελα τωρα|ela tora|ela twra|τωρα μπορω|kom nu",
);
/** From Sunday on, as a date counts them. */
const DAYS = [
	"sunday|κυριακη|kyriaki|sondag",
	"monday|δευτερα|deftera|mandag",
	"tuesday|τριτη|triti|tisdag",
	"wednesday|τεταρτη|tetarti|onsdag",
	"thursday|πεμπτη|pempti|torsdag",
	"friday|παρασκευη|paraskevi|fredag",
	"saturday|σαββατο|savvato|sabbato|lordag",
].map((names) => words(names));
const MORNING = words("morning|πρωι|proi|morgonen|am|πμ");
const WITH_TIME = words(
	"come|coming|see you|c u|meet|be there|pick (?:me|you) up|ελα|ερχομαι|ερθω|ερθεισ|τα λεμε|βρεθουμε|ela|erxomai|erhomai|ertho|vrethoume|ses|kom|kommer|ok|okay|perfect|deal",
);
const NOT = words(
	"can'?t|cannot|not|no|never|busy|was|were|had|did|yesterday|last night|δεν|δε|μην|οχι|ημουν|ειχα|χθεσ|εχθεσ|den|oxi|ohi|imoun|xthes|inte|kan inte|var|igar",
);
const TIME =
	/(?:(?<![\p{L}\d])(?:at|around|about|by|after|till|στισ|στη|κατα|μετα τισ|γυρω στισ|stis|kata|kl|klockan|vid|@) ?)?(?<![\d:.])(\d{1,2})(?:[:.](\d{2}))? ?(am|pm|πμ|μμ|a\.m\.|p\.m\.)?(?![\d:.%€$]|\p{L}| ?(?:km|min|cm|kg|m |years|yo|λεπτα|χρονων|ετων|euro|ευρω|kr))/u;

export type SaidWhen = {
	at: number;
	time: "time" | "day" | "weekend";
};

/** Minutes after midnight, or null when no time of day is in there. */
function timeIn(text: string): number | null {
	const found = TIME.exec(text);
	if (found === null) return null;
	const [all, hours, minutes, half] = found;
	// A number alone is one of many things.
	if (minutes === undefined && half === undefined && !/^\D/u.test(all))
		return null;
	let hour = Number(hours);
	const minute = Number(minutes ?? 0);
	if (hour > 24 || minute > 59) return null;
	const morning = half?.startsWith("a") === true || half === "πμ";
	if (morning) return (hour % 12) * 60 + minute;
	const evening = half !== undefined;
	if (evening) hour = (hour % 12) + 12;
	// Nobody writes 22 for what is said as ten.
	else if (hour > 0 && hour < 12 && !MORNING.test(text)) hour += 12;
	else if (hour === 12 && !MORNING.test(text) && TONIGHT.test(text))
		hour = 24;
	return hour * 60 + minute;
}

/** When he says that they meet, seen from the moment he wrote it. */
export function whenIn(said: string, sentAt: number): SaidWhen | null {
	const text = plain(said);
	if (NOT.test(text) || text.length > 200) return null;
	const minutes = timeIn(text);
	let choice: WhenChoice | null = null;
	let day: number | undefined;
	if (NOW.test(text)) choice = "now";
	else if (TOMORROW.test(text)) choice = "tomorrow";
	else if (TONIGHT.test(text)) choice = "tonight";
	else if (WEEKEND.test(text)) choice = "weekend";
	else {
		const weekday = DAYS.findIndex((names) => names.test(text));
		if (weekday >= 0) {
			const date = new Date(sentAt);
			const until = (weekday - date.getDay() + 7) % 7 || 7;
			day = new Date(
				date.getFullYear(),
				date.getMonth(),
				date.getDate() + until,
			).getTime();
			choice = "day";
		} else if (minutes !== null && WITH_TIME.test(text)) choice = "tonight";
	}
	if (choice === null) return null;
	const when = whenFor(choice, {
		...{ now: sentAt, minutes },
		...(day !== undefined && { day }),
	});
	if (when.time === "weekend" || minutes === null || choice === "now")
		return when;
	// "Come at 1" at eleven in the evening means the night that begins.
	return when.at < sentAt - 60 * 60_000 && choice === "tonight"
		? { ...when, at: atMinutes(when.at, minutes + 12 * 60) }
		: when;
}

const WANTS = words(
	[
		"let'?s (?:meet|do it|do this|fuck|hook ?up|hang)",
		"(?:wanna|want to|would love to|would like to|love to|like to) (?:meet|come|fuck|hook ?up|see you|have you|try|suck|ride|breed)",
		"i'?m down|im down|i want you|want you|come over|come to (?:me|mine|my place)|i can come|i'?ll come|i can host you|can'?t wait",
		"να βρεθουμε|να τα πουμε απο κοντα|ελα απο (?:δω|εδω|μενα)|ελα σπιτι|ερχομαι|θελω να (?:σε δω|ερθω|ερθεισ|σε γαμησω|με γαμησεισ|βρεθουμε)|σε θελω|ψηνομαι|παμε",
		"na (?:vrethoume|brethoume)|ela apo (?:do|dw|edo|mena)|ela spiti|erxomai|erhomai|thelo na (?:se do|ertho|vrethoume)|se thelo|psinomai|pame",
		"ska vi (?:ses|traffas)|vill (?:ses|traffas|ha dig)|kom (?:hit|over)|jag kommer|jag ar sugen",
	].join("|"),
);

export type Line = { mine: boolean; text: string | null; at: number };

/** Both said lately that they want it. The lines are newest first. */
export function bothWant(
	lines: readonly Line[],
	{ now, within }: { now: number; within: number },
): boolean {
	const said = { mine: false, his: false };
	for (const { mine, text, at } of lines) {
		if (now - at > within) break;
		if (text === null) continue;
		const one = plain(text);
		if (!WANTS.test(one) || NOT.test(one)) continue;
		said[mine ? "mine" : "his"] = true;
	}
	return said.mine && said.his;
}

/** His last word of when, while that is still ahead. */
export function planIn<Of extends Line>(
	lines: readonly Of[],
	{ now, within }: { now: number; within: number },
): { line: Of; when: SaidWhen } | null {
	for (const line of lines) {
		if (now - line.at > within) return null;
		if (line.mine || line.text === null) continue;
		const when = whenIn(line.text, line.at);
		if (when === null) continue;
		const end =
			when.at +
			(when.time === "time" ? 0 : when.time === "day" ? DAY : 2 * DAY);
		return end > now ? { line, when } : null;
	}
	return null;
}
const DAY = 24 * 60 * 60_000;
