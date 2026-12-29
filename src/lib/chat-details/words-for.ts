import { preferencesSnapshot } from "#lib/app-data/preferences.svelte.ts";
import { describeDetail } from "#lib/details/fields.ts";
import type { DetailKey } from "#lib/details/model.ts";
import { type PlainMessageKey, t } from "#lib/i18n/index.ts";
import { HealthPractice, MeetAt } from "#lib/model/users/profiles.ts";
import { tagNames } from "./chat-details.svelte";
import type { Suggestion } from "./suggest";

/** What would be on his profile. */
export const wordsFor = ({
	key,
	value,
}: Pick<Suggestion, "key" | "value">): string => {
	// Grindr has some of them in his own words, like "My Place".
	const ofHim = OF_HIM[`${key}:${value}`];
	if (ofHim !== undefined) return t(ofHim);
	return describeFull({ key, value });
};

const OF_HIM: Record<string, PlainMessageKey> = {
	[`meetAt:${MeetAt.MyPlace}`]: "added.chatDetails.his.place",
	[`meetAt:${MeetAt.YourPlace}`]: "added.chatDetails.his.yourPlace",
	[`sexualHealth:${HealthPractice.PrEP}`]: "added.chatDetails.his.prep",
	[`sexualHealth:${HealthPractice.DoxyPEP}`]: "added.chatDetails.his.doxyPep",
};

const describeFull = ({
	key,
	value,
}: Pick<Suggestion, "key" | "value">): string =>
	describeDetail({
		key,
		value: typeof value === "string" ? [value] : value,
		labels: {
			genders: () => undefined,
			pronouns: () => undefined,
			tags: (tag) => tagNames().get(tag),
		},
		units: preferencesSnapshot().units,
	}) ?? "";

const FIELD: Partial<Record<DetailKey, PlainMessageKey>> = {
	sexualPosition: "settings.profile.fields.position",
	profileTags: "added.chatDetails.sheet.tag",
	meetAt: "settings.profile.fields.meetAt",
	lookingFor: "settings.profile.fields.lookingFor",
	relationshipStatus: "settings.profile.fields.relationshipStatus",
	age: "settings.profile.fields.age",
	hivStatus: "settings.profile.fields.hivStatus",
	sexualHealth: "settings.profile.fields.sexualHealthPractices",
};

/** Which part of the profile that is, null when the value says it itself. */
export function fieldOf({ key }: Pick<Suggestion, "key">): string | null {
	const label = FIELD[key];
	return label === undefined ? null : t(label);
}
