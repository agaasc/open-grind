import { formatDate, formatInteger, formatList } from "#lib/i18n/format.ts";
import {
	acceptNSFWPics,
	bodyTypes,
	ethnicities,
	healthPractices,
	hivStatuses,
	lookingFor,
	meetAt,
	type Profile,
	relationshipStatuses,
	sexualPositions,
	tribes,
	vaccines,
} from "#lib/model/users/profiles.ts";
import {
	formatHeight,
	formatWeightGrams,
	type UnitSystem,
} from "#lib/util/units.ts";
import type { DetailKey, GivenDetails } from "./model";

export type DetailValue = NonNullable<GivenDetails[DetailKey]> | null;

/** What his profile on Grindr says, null for nothing. */
export function onGrindr(profile: Profile, key: DetailKey): DetailValue {
	const value = profile[key] as DetailValue | undefined;
	if (value === undefined || value === null || value === "") return null;
	return Array.isArray(value) && value.length === 0 ? null : value;
}

const LABELS: Partial<Record<DetailKey, Record<number, string>>> = {
	sexualPosition: sexualPositions,
	bodyType: bodyTypes,
	grindrTribes: tribes,
	tribesImInto: tribes,
	ethnicity: ethnicities,
	relationshipStatus: relationshipStatuses,
	lookingFor,
	meetAt,
	nsfw: acceptNSFWPics,
	hivStatus: hivStatuses,
	sexualHealth: healthPractices,
	vaccines,
};

/** A detail in words, null for none. */
export function describeDetail({
	key,
	value,
	labels: { genders, pronouns, tags },
	units,
}: {
	key: DetailKey;
	value: DetailValue;
	/** Of the lists that Grindr sends. */
	labels: {
		genders: (id: number) => string | undefined;
		pronouns: (id: number) => string | undefined;
		tags: (key: string) => string | undefined;
	};
	units: UnitSystem;
}): string | null {
	if (value === null) return null;
	const labelOf = (one: number | string): string =>
		(typeof one === "string"
			? tags(one)
			: key === "genders"
				? genders(one)
				: key === "pronouns"
					? pronouns(one)
					: LABELS[key]?.[one]) ?? String(one);
	if (Array.isArray(value)) return formatList(value.map(labelOf));
	if (typeof value === "string") return value;
	switch (key) {
		case "height":
			return formatHeight(value, units);
		case "weight":
			return formatWeightGrams(value, units);
		case "lastTestedDate":
			return formatDate({ date: value, preset: "monthYear" });
		case "age":
			return formatInteger(value);
		default:
			return labelOf(value);
	}
}
