import { formatClockTime, formatInteger } from "#lib/i18n/format.ts";
import { t } from "#lib/i18n/index.ts";
import {
	type Line,
	rinsesToday,
	rinseState,
	startsAt,
	STEP,
	stepsToTell,
} from "./bottoming";
import {
	assistant,
	healthItems,
	helperFor,
	prepLines,
	preps,
	stoolFor,
} from "./health.svelte";
import type { Assistant, AssistantStep, Prep } from "./model";

export const stepName = (step: AssistantStep): string =>
	step.name || t(`added.health.bottom.${step.kind}`);
export const stepText = (step: AssistantStep): string =>
	step.text ||
	(step.kind === "own" ? "" : t(`added.health.bottom.${step.kind}Text`));

export function lineName(line: Line, prep: Prep): string {
	if (line.step !== null) return stepName(line.step);
	if (line.kind === "helper") return helperFor(prep)?.name ?? "";
	if (line.kind === "stool") return stoolFor()?.name ?? "";
	return t("added.health.bottom.meet");
}
export function lineText(line: Line): string {
	if (line.step !== null) return stepText(line.step);
	if (line.kind === "helper") return t("added.health.bottom.helperText");
	if (line.kind === "stool") return t("added.health.bottom.stoolText");
	return t("added.health.bottom.meetText");
}
export const lineTime = ({ from, until, kind }: Line): string =>
	until !== null
		? t("added.health.bottom.range", {
				from: formatClockTime(from),
				until: formatClockTime(until),
			})
		: kind === "stop"
			? t("added.health.bottom.from", { time: formatClockTime(from) })
			: formatClockTime(from);

/** "1 h 30 min" */
export function spanText(minutes: number): string {
	const hours = Math.floor(minutes / 60);
	const rest = Math.round((minutes % 60) * 10) / 10;
	const words = { hours: formatInteger(hours), minutes: String(rest) };
	if (hours === 0) return t("added.health.bottom.m", words);
	return t(
		rest === 0 ? "added.health.bottom.h" : "added.health.bottom.hm",
		words,
	);
}
export const stepWhen = ({ anchor, from }: AssistantStep): string =>
	t(`added.health.bottom.${anchor === "meal" ? "afterIt" : "beforeIt"}`, {
		time: spanText(from),
	});

const LISTS = { good: "goodList", skip: "skipList", fast: "fastList" } as const;
export const foodOf = (which: keyof typeof LISTS): string[] =>
	assistant()[which] ?? t(`added.health.bottom.${LISTS[which]}`).split(", ");

function wordsOf(line: Line, prep: Prep, { discreet }: Assistant) {
	if (!discreet)
		return {
			title: lineName(line, prep),
			body:
				line.kind === "stop"
					? t("added.health.bottom.prepFor", {
							time: formatClockTime(startsAt(prep)),
						})
					: lineText(line),
		};
	const title =
		line.kind === "meal"
			? t("added.health.bottom.noticeMeal")
			: line.kind === "stop"
				? t("added.health.bottom.noticeStop")
				: t("added.health.bottom.noticeNext");
	return { title, body: "" };
}

/** What iOS says for the next meets he gets ready for. */
export function stepNotices(now: number) {
	const own = assistant();
	return preps(now)
		.slice(0, 2)
		.flatMap((prep) => {
			const lines = prepLines(prep, now);
			const notice = (id: string, at: number, line: Line) => ({
				...{ group: `${STEP}${prep.id}:${id}`, at, loud: own.loud },
				words: wordsOf(line, prep, own),
			});
			const rinse = lines.find(({ kind }) => kind === "rinse");
			const waitUntil =
				rinse === undefined || rinse.state === "done" || prep.stopped
					? null
					: rinseState({
							...{
								assistant: own,
								prep,
								until: rinse.until,
								now,
							},
							today: rinsesToday(healthItems("prep"), now),
						}).waitUntil;
			return [
				...stepsToTell({ prep, lines, now }).map((line) =>
					notice(line.id, line.from, line),
				),
				// The wait between two of them is over.
				...(rinse === undefined || waitUntil === null
					? []
					: [notice("again", waitUntil, rinse)]),
			];
		});
}
