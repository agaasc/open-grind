import {
	sexualPositionIcons,
	sexualPositionOrder,
} from "#lib/components/profile/sexual-position-icons.ts";
import type { PlainMessageKey } from "#lib/i18n/types.ts";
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
import { optionsFromMap } from "#lib/util/options.ts";
import type { DetailKey, GivenDetails } from "./model";

type Icon = (typeof sexualPositionIcons)[keyof typeof sexualPositionIcons];
export type Choice = { value: number | string; label: string; icon?: Icon };

/** Lists that Grindr sends. */
export type FetchedList = "genders" | "pronouns" | "tags";

export type DetailField = { key: DetailKey; label: PlainMessageKey } & (
	| { kind: "name" | "text" | "date" | "height" | "weight" }
	| { kind: "number"; min: number; max: number }
	| { kind: "one" | "many"; options: Choice[] }
	| { kind: "many"; options: FetchedList; max: number }
);

const positions: Choice[] = sexualPositionOrder.map((value) => ({
	value,
	get label() {
		return sexualPositions[value];
	},
	icon: sexualPositionIcons[value],
}));

const F = "settings.profile.fields" as const;

/** Everything that Edit Profile has, in its order. */
export const detailGroups: { title: PlainMessageKey; fields: DetailField[] }[] =
	[
		{
			title: "settings.profile.sections.basics",
			fields: [
				{ key: "displayName", label: "added.names.one", kind: "name" },
				{
					key: "age",
					label: `${F}.age`,
					kind: "number",
					min: 18,
					max: 99,
				},
				{
					...{ key: "sexualPosition", label: `${F}.position` },
					...{ kind: "one", options: positions },
				},
				{ key: "height", label: `${F}.height`, kind: "height" },
				{ key: "weight", label: `${F}.weight`, kind: "weight" },
				{
					...{ key: "bodyType", label: `${F}.bodyType` },
					...{ kind: "one", options: optionsFromMap(bodyTypes) },
				},
			],
		},
		{
			title: "settings.profile.sections.about",
			fields: [
				{
					...{ key: "profileTags", label: `${F}.tags` },
					...{ kind: "many", options: "tags", max: 30 },
				},
				{ key: "aboutMe", label: `${F}.aboutMe`, kind: "text" },
			],
		},
		{
			title: "common.profileSections.stats",
			fields: [
				{
					...{ key: "genders", label: `${F}.gender` },
					...{ kind: "many", options: "genders", max: 3 },
				},
				{
					...{ key: "pronouns", label: `${F}.pronouns` },
					...{ kind: "many", options: "pronouns", max: 3 },
				},
				{
					...{ key: "grindrTribes", label: "added.details.tribes" },
					...{ kind: "many", options: optionsFromMap(tribes) },
				},
				{
					...{ key: "ethnicity", label: `${F}.ethnicity` },
					...{ kind: "one", options: optionsFromMap(ethnicities) },
				},
				{
					key: "relationshipStatus",
					label: `${F}.relationshipStatus`,
					kind: "one",
					options: optionsFromMap(relationshipStatuses),
				},
			],
		},
		{
			title: "common.profileSections.expectations",
			fields: [
				{
					...{ key: "lookingFor", label: `${F}.lookingFor` },
					...{ kind: "many", options: optionsFromMap(lookingFor) },
				},
				{
					...{ key: "meetAt", label: `${F}.meetAt` },
					...{ kind: "many", options: optionsFromMap(meetAt) },
				},
				{
					...{ key: "nsfw", label: `${F}.acceptNsfwPics` },
					...{ kind: "one", options: optionsFromMap(acceptNSFWPics) },
				},
				{
					...{
						key: "tribesImInto",
						label: "added.details.tribesInto",
					},
					...{ kind: "many", options: optionsFromMap(tribes) },
				},
			],
		},
		{
			title: "common.profileSections.health",
			fields: [
				{
					...{ key: "hivStatus", label: `${F}.hivStatus` },
					...{ kind: "one", options: optionsFromMap(hivStatuses) },
				},
				{
					key: "lastTestedDate",
					label: `${F}.lastTested`,
					kind: "date",
				},
				{
					key: "sexualHealth",
					label: `${F}.sexualHealthPractices`,
					kind: "many",
					options: optionsFromMap(healthPractices),
				},
				{
					...{ key: "vaccines", label: `${F}.vaccines` },
					...{ kind: "many", options: optionsFromMap(vaccines) },
				},
			],
		},
	];

export type DetailValue = NonNullable<GivenDetails[DetailKey]> | null;

/** What his profile on Grindr says, null for nothing. */
export function onGrindr(profile: Profile, key: DetailKey): DetailValue {
	const value = profile[key] as DetailValue | undefined;
	if (value === undefined || value === null || value === "") return null;
	return Array.isArray(value) && value.length === 0 ? null : value;
}

export const heightRange = { min: 120, max: 250 };
export const weightRange = { min: 30, max: 250 };
