import { formatDate, formatList } from "#lib/i18n/format.ts";
import { t } from "#lib/i18n/index.ts";
import { faces } from "#lib/meets/people.svelte.ts";
import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
import { healthItems } from "./health.svelte";

/** Names only while the meets are open, else nothing at all. */
export function names(): (people: readonly string[]) => string {
	const face = faces();
	return (people) =>
		formatList(
			people.flatMap((id) => {
				const person = privateHistory.loaded
					? privateHistory.personById(id)
					: null;
				if (person === null) return [];
				const { name } = face({ person, profileId: person.profileId });
				return name === "" ? [] : [name];
			}),
		);
}

/** With whom the sex was that started the clock. */
export function whoSince(since: number): string[] {
	const sex = healthItems("sex").find(({ at }) => at === since);
	const meeting = privateHistory.meetings.find(({ id }) => id === sex?.meet);
	const planned = healthItems("planned").find(({ at }) => at === since);
	const plan = privateHistory.plans.find(({ id }) => id === planned?.id);
	return meeting?.people ?? plan?.people ?? [];
}

export const shortDay = (day: number): string =>
	formatDate({ date: day, preset: "monthDay" });

export const longDay = (day: number): string =>
	formatDate({
		date: day,
		preset:
			new Date(day).getFullYear() === new Date().getFullYear()
				? "monthDay"
				: "monthDayYear",
	});

export const orNoName = (name: string): string =>
	name || t("added.health.inform.someone");
