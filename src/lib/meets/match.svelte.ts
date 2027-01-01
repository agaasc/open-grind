import { preferencesSnapshot } from "#lib/app-data/preferences.svelte.ts";
import {
	dislikedBy,
	suggestionsFor,
	tagNames,
} from "#lib/chat-details/chat-details.svelte.ts";
import { changesFrom, type OnProfile } from "#lib/chat-details/suggest.ts";
import { givenTo } from "#lib/details/details.svelte.ts";
import { formatDate, formatNumber } from "#lib/i18n/format.ts";
import { t } from "#lib/i18n/index.ts";
import {
	HealthPractice,
	HivStatus,
	hivStatuses,
	sexualPositions,
} from "#lib/model/users/profiles.ts";
import { protectionNames } from "#lib/private-history/describe.ts";
import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
import {
	BAREBACK,
	CONDOMS,
	onceEach,
	wishOfTag,
} from "#lib/private-history/words.ts";
import { getNow } from "#lib/util/now.ts";
import { formatDistance } from "#lib/util/units.ts";
import { knownProfile } from "./known.svelte.ts";
import {
	COMES,
	DISTANCE,
	HOSTS,
	knownFrom,
	type KnownOfHim,
	type Match,
	matchOf,
	type OfProfile,
	positions,
	type Reason,
	wishOfHealth,
	wishOfPosition,
} from "./match.ts";

/**
 * His profile, what was noted about him, and what he wrote. Nothing is asked
 * of Grindr for it.
 */
export function knownOf({
	profileId,
	metres,
	shown,
}: {
	profileId: number;
	metres: number | null;
	/** His profile as it is on the screen, which is newer than the saved one. */
	shown?: OfProfile;
}): KnownOfHim {
	const profile = { ...knownProfile(profileId), ...shown };
	const said = changesFrom({
		suggestions: suggestionsFor(profileId, profile as OnProfile),
		theirs: profile as OnProfile,
		given: givenTo(profileId),
	});
	return knownFrom({
		profile: { ...profile, ...said } as OfProfile,
		tastes: privateHistory.person(profileId)?.tastes ?? {},
		dislikes: dislikedBy(profileId),
		metres,
		now: getNow(),
	});
}

export function matchFor(
	who: Parameters<typeof knownOf>[0] | null,
): Match | null {
	const { wishes, wishKm } = privateHistory.settings;
	// Without a single wish nothing has to be looked up.
	if (who === null || Object.keys(wishes).length === 0) return null;
	return matchOf(knownOf(who), { levels: wishes, km: wishKm });
}

/** Where the marks show. The tab uses `matchFor`, also without them. */
export const shownMatch = (
	place: "showOnProfiles" | "showInGrid" | "showInChats",
	who: () => Parameters<typeof knownOf>[0] | null,
): Match | null =>
	privateHistory.open && privateHistory.settings[place]
		? matchFor(who())
		: null;

const far = (metres: number) =>
	formatDistance(metres, preferencesSnapshot().units);

/** A round number stays one. */
const withinKm = (km: number) =>
	preferencesSnapshot().units === "imperial"
		? far(km * 1000)
		: formatNumber({ value: km, preset: "radiusKilometers" });

/** A tag of Grindr or his own one, as he reads it. */
function tagName(key: string): string {
	for (const [tag, text] of tagNames())
		if (wishOfTag(tag) === key) return text;
	return (
		privateHistory.settings.tastes.find((tag) => wishOfTag(tag) === key) ??
		key.slice(key.indexOf(":") + 1)
	);
}

/** What a slider is called. */
export function wishName(key: string): string {
	const position = positions.find((one) => wishOfPosition(one) === key);
	if (position !== undefined) return sexualPositions[position];
	switch (key) {
		case BAREBACK:
			return t(protectionNames.none);
		case CONDOMS:
			return t("added.private.protection.condoms");
		case HOSTS:
			return t("added.meets.into.hosts");
		case COMES:
			return t("added.meets.into.comes");
		case DISTANCE:
			return t("added.meets.into.distance", {
				distance: withinKm(privateHistory.settings.wishKm),
			});
		case wishOfHealth("prep"):
			return t("added.meets.into.prep");
		case wishOfHealth("tested"):
			return t("added.meets.into.tested");
		case wishOfHealth("status"):
			return t("added.meets.into.status");
		default:
			return tagName(key);
	}
}

/** What he is, in the words of a reason: "Can’t host" where he should. */
export function reasonName(
	{ key, level, fits }: Reason,
	metres: number | null,
) {
	if (key === DISTANCE && metres !== null)
		return t("added.meets.fit.away", { distance: far(metres) });
	const has = level > 2 === fits;
	if (has) return wishName(key);
	if (key === HOSTS) return t("added.meets.fit.cantHost");
	if (key === COMES) return t("added.meets.fit.doesntCome");
	return t("added.meets.fit.no", { name: wishName(key) });
}

/** The first few things that fit, or else those that do not. */
export function inShort(
	{ reasons }: Match,
	metres: number | null,
	most = 4,
): string {
	const fitting = reasons.filter(({ fits }) => fits);
	return (fitting.length > 0 ? fitting : reasons)
		.slice(0, most)
		.map((reason) => reasonName(reason, metres))
		.join(", ");
}

export const levelNames = [
	"added.meets.into.level.never",
	"added.meets.into.level.ratherNot",
	"added.meets.into.level.dontCare",
	"added.meets.into.level.like",
	"added.meets.into.level.mustHave",
] as const;

/** So many of the things he is into are offered as agreed. */
const MOST_AGREED = 8;

/** What he said he does and likes, that he is into himself first. */
export function agreedWith(people: readonly string[]): string[] {
	const { wishes } = privateHistory.settings;
	const [only] = people;
	const profileId = privateHistory.personById(only ?? "")?.profileId ?? null;
	if (people.length !== 1 || profileId === null) return [];
	const { safe, tags } = knownOf({ profileId, metres: null });
	const level = (key: string) => wishes[key] ?? 2;
	const names = [
		...(safe ?? []),
		...[...tags].flatMap(([key, likes]) => (likes ? [key] : [])),
	]
		.filter((key) => level(key) >= 2)
		.sort((a, b) => level(b) - level(a))
		.map(wishName);
	return onceEach(names, tagNames()).slice(0, MOST_AGREED);
}

/** What he says about his health, in his own profile or words. */
export function healthSaid({
	hivStatus,
	lastTestedDate,
	sexualHealth,
}: OfProfile): string {
	return [
		hivStatus ? hivStatuses[hivStatus as keyof typeof hivStatuses] : null,
		hivStatus !== HivStatus.NegativeOnPrep &&
		sexualHealth?.includes(HealthPractice.PrEP)
			? t("added.meets.summary.prep")
			: null,
		sexualHealth?.includes(HealthPractice.DoxyPEP)
			? t("added.meets.summary.doxy")
			: null,
		lastTestedDate
			? t("added.meets.summary.tested", {
					date: formatDate({
						date: lastTestedDate,
						preset: "monthYear",
					}),
				})
			: null,
	]
		.filter((part) => part !== null)
		.join(", ");
}
