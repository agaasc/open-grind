import { startOfDay } from "./doses";
import type { Assistant, AssistantStep, Prep, PrepRinse } from "./model";

const MINUTE = 60_000;
/** It stays on the screen for a bit when he is late. */
const AFTER = 60 * MINUTE;
/** Before the first step there is nothing to do yet. */
const EARLY = 30 * MINUTE;

/** The id of what gets ready for this plan. */
export const PREP_OF = "prep-of:";
export const STEP = "step:";
/** Lines that are not among the steps he can change. */
export const HELPER_LINE = "helper";
export const STOOL_LINE = "stool";
export const MEET_LINE = "meet";

export type LineKind =
	| AssistantStep["kind"]
	| typeof HELPER_LINE
	| typeof STOOL_LINE
	| typeof MEET_LINE;

export type Line = {
	id: string;
	kind: LineKind;
	/** Null for a medicine and for the meet itself. */
	step: AssistantStep | null;
	from: number;
	until: number | null;
	state: "done" | "now" | "past" | "next";
};

/** When it begins, with what was added because he is late. */
export const startsAt = ({ at, later }: Pick<Prep, "at" | "later">): number =>
	at + later * MINUTE;

/** Everything with its time, the first one first. */
export function linesOf({
	assistant,
	prep,
	helperHours,
	hasHelper,
	hasStool,
	now,
}: {
	assistant: Assistant;
	prep: Prep;
	helperHours: number;
	hasHelper: boolean;
	hasStool: boolean;
	now: number;
}): Line[] {
	const start = startsAt(prep);
	const steps = assistant.steps.filter(
		({ id, on }) => on && !prep.off.includes(id),
	);
	// The rest of the meal counts from when he really ate.
	const meal = assistant.steps.find(({ kind }) => kind === "meal");
	const mealAt = start - (meal?.from ?? 180) * MINUTE;
	const ateAt = (meal && prep.done[meal.id]) ?? mealAt;
	const lines = steps.map((step) => {
		const time = (minutes: number) =>
			step.anchor === "meal"
				? ateAt + minutes * MINUTE
				: start - minutes * MINUTE;
		return {
			...{ id: step.id, kind: step.kind as LineKind, step },
			from: time(step.from),
			until: step.until === null ? null : time(step.until),
		};
	});
	const extra = (id: LineKind, from: number) => ({
		...{ id, kind: id, step: null, from, until: null },
	});
	if (hasStool)
		lines.push(
			extra(
				STOOL_LINE,
				assistant.stoolBefore === null
					? mealAt
					: start - assistant.stoolBefore * MINUTE,
			) as never,
		);
	if (hasHelper)
		lines.push(
			extra(HELPER_LINE, start - helperHours * 60 * MINUTE) as never,
		);
	lines.sort((a, b) => a.from - b.from);
	const isDone = (id: string) => prep.done[id] !== undefined;
	// A later step ends the one before, but a medicine waits for an answer.
	const current = lines.findLast(
		({ step, from }) => step !== null && from <= now,
	);
	const isNow = ({ step, from }: Omit<Line, "state">) =>
		now < start && (step === null ? from <= now : from === current?.from);
	return [...lines, extra(MEET_LINE, start) as never].map(
		(line: Omit<Line, "state">): Line => ({
			...line,
			state: isDone(line.id)
				? "done"
				: line.kind !== MEET_LINE && isNow(line)
					? "now"
					: line.from <= now
						? "past"
						: "next",
		}),
	);
}

/** From shortly before the first step until a while after it began. */
export const isOpen = (
	prep: Prep,
	{ lines, now }: { lines: readonly Line[]; now: number },
): boolean =>
	!prep.stopped &&
	now >= (lines[0]?.from ?? startsAt(prep)) - EARLY &&
	now < startsAt(prep) + AFTER;

export const isAhead = (prep: Prep, now: number): boolean =>
	!prep.stopped && now < startsAt(prep) + AFTER;

export type RinseState = "rinse" | "wait" | "enough" | "late";

/** All of the day count, also those for another meet. */
export const rinsesToday = (preps: readonly Prep[], now: number): number =>
	preps
		.flatMap(({ rinses }) => rinses)
		.filter(({ at }) => startOfDay(at) === startOfDay(now)).length;

export function rinseState({
	assistant,
	prep,
	today,
	until,
	now,
}: {
	assistant: Assistant;
	prep: Prep;
	/** How many there were on this day, for whomever. */
	today: number;
	/** Later than this the water has no time to come out. */
	until: number | null;
	now: number;
}): { state: RinseState; waitUntil: number | null; canMore: boolean } {
	const last: PrepRinse | undefined = prep.rinses.at(-1);
	const most = Math.max(assistant.rinses, assistant.most);
	const allowed = prep.extra ? most : assistant.rinses;
	const left = until === null || now <= until;
	const canMore =
		!prep.extra && today < most && assistant.rinses < most && left;
	const answer = (state: RinseState, waitUntil: number | null = null) => ({
		...{ state, waitUntil, canMore: state === "enough" && canMore },
	});
	if (today >= most) return answer("enough");
	if (last !== undefined) {
		if (last.look === "clear" && !prep.extra) return answer("enough");
		if (today >= allowed) return answer("enough");
	} else if (today >= allowed) return answer("enough");
	if (!left) return answer("late");
	const waitUntil =
		last === undefined ? 0 : last.at + assistant.waitSeconds * 1000;
	return waitUntil > now && !prep.skipWait
		? answer("wait", waitUntil)
		: answer("rinse");
}

/** What the phone still has to say about it. */
export function stepsToTell({
	prep,
	lines,
	now,
}: {
	prep: Prep;
	lines: readonly Line[];
	now: number;
}): Line[] {
	if (prep.stopped) return [];
	return lines.filter(
		({ kind, step, from, state }) =>
			from > now &&
			state !== "done" &&
			(step?.remind ?? kind === STOOL_LINE),
	);
}
