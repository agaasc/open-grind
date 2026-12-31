import { formatClockTime, formatDate, formatList } from "#lib/i18n/format.ts";
import { t } from "#lib/i18n/index.ts";
import { dayKey } from "#lib/private-history/calendar.ts";
import { nameOfPerson } from "#lib/private-history/face.svelte.ts";
import type { Plan } from "#lib/private-history/model.ts";
import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
import { getNow } from "#lib/util/now.ts";
import type { Stay } from "./stays.ts";

const DAY = 24 * 60 * 60_000;

/** Such as "Jan 2 to Jan 5". */
export const stayDays = ({ at, until }: Pick<Stay, "at" | "until">): string =>
	t("added.meets.stay.days", {
		from: formatDate({ date: at, preset: "monthDay" }),
		until: formatDate({ date: until, preset: "monthDay" }),
	});

/** "until Tuesday, 10:00" */
export const stayEnds = ({ until }: Pick<Stay, "until">, now = getNow()) =>
	t("added.meets.stay.until", {
		when: `${formatDate({
			date: until,
			preset: until - now < 6 * DAY ? "weekday" : "weekdayMonthDay",
		})}, ${formatClockTime(until)}`,
	});

/** Who is coming, also those he can not name. */
export function planNames({
	people,
	unknownPeople,
}: Pick<Plan, "people" | "unknownPeople">): string {
	const names = people.map((id) => {
		const person = privateHistory.personById(id);
		return nameOfPerson(person) || t("added.private.with.unnamed");
	});
	if (unknownPeople === 0) return formatList(names);
	const others = t("added.private.with.others", { count: unknownPeople });
	return names.length === 0 ? others : `${formatList(names)}, ${others}`;
}

/** Such as "Tonight, 22:00", "Saturday" or "This weekend". */
export function planWhen(
	{ at, time, until = null }: Pick<Plan, "at" | "time"> & Partial<Plan>,
	now = getNow(),
): string {
	if (at === null || time === "open") return t("added.meets.plan.open");
	if (until !== null) return stayDays({ at, until });
	if (time === "weekend" && at - now < 7 * DAY)
		return t("added.meets.plan.weekend");
	const evening = new Date(at).getHours() >= 17 || time !== "time";
	const day =
		dayKey(at) === dayKey(now)
			? t(evening ? "added.meets.plan.tonight" : "added.meets.plan.today")
			: dayKey(at) === dayKey(now + DAY)
				? t("added.meets.plan.tomorrow")
				: dayKey(at) === dayKey(now - DAY)
					? t("added.meets.plan.yesterday")
					: formatDate({
							date: at,
							preset:
								at > now && at - now < 6 * DAY
									? "weekday"
									: "weekdayMonthDay",
						});
	return time === "time" ? `${day}, ${formatClockTime(at)}` : day;
}

/** On one line, where there is only room for that. */
export const planInShort = (plan: Plan): string =>
	[planWhen(plan), plan.place].filter((part) => part !== "").join(", ");

/** The next one with him, for a line about him. */
export function nextPlanWith(personId: string): Plan | null {
	const waiting = privateHistory
		.plansWith(personId)
		.filter(({ outcome }) => outcome === null)
		.sort((a, b) => (a.at ?? Infinity) - (b.at ?? Infinity));
	return waiting[0] ?? null;
}
