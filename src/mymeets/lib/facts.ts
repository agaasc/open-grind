import { cityOf } from "#lib/cities/cities.svelte.ts";
import { formatList, formatRelativeTime } from "#lib/i18n/format.ts";
import { t } from "#lib/i18n/index.ts";
import { knownProfile } from "#lib/meets/known.svelte.ts";
import { contactWith } from "#lib/meets/people.svelte.ts";
import { lookingFor, sexualPositions } from "#lib/model/users/profiles.ts";
import { preferencesSnapshot } from "#lib/app-data/preferences.svelte.ts";
import { phoneOf } from "#lib/phones/phones.svelte.ts";
import type { Person } from "#lib/private-history/model.ts";
import { accountsOf } from "#lib/socials/socials.svelte.ts";
import { networkName } from "#lib/socials/networks.ts";
import { formatDistance } from "#lib/util/units.ts";

export type Fact = { name: string; value: string };

/** What is known of someone, from the journal and from his profile. */
export function factsOf({
	profileId,
	person,
	now,
}: {
	profileId: number | null;
	person: Person | null;
	now: number;
}): Fact[] {
	const profile = knownProfile(profileId);
	const contact = contactWith(profileId);
	const position = profile.sexualPosition as
		| keyof typeof sexualPositions
		| null
		| undefined;
	const looks = (profile.lookingFor ?? []) as (keyof typeof lookingFor)[];
	const phone =
		person?.phone || (profileId === null ? "" : (phoneOf(profileId) ?? ""));
	const facts: [string, string | null | undefined][] = [
		[
			t("added.mymeets.facts.wrote"),
			contact?.wroteAt == null
				? null
				: formatRelativeTime({
						date: contact.wroteAt,
						baseDate: now,
					}),
		],
		[
			t("added.mymeets.facts.position"),
			position == null ? null : sexualPositions[position],
		],
		[
			t("added.mymeets.facts.into"),
			formatList(
				Object.entries(person?.tastes ?? {}).flatMap(([name, taste]) =>
					taste === "likes" ? [name] : [],
				),
			),
		],
		[
			t("added.mymeets.facts.lookingFor"),
			formatList(looks.map((one) => lookingFor[one])),
		],
		[t("added.mymeets.facts.city"), cityOf(profileId ?? undefined)?.name],
		[
			t("added.mymeets.facts.away"),
			contact?.metres == null
				? null
				: formatDistance(contact.metres, preferencesSnapshot().units),
		],
		[t("added.private.person.phone"), phone],
		...(profileId === null ? [] : accountsOf(profileId)).map(
			({ network, handle }): [string, string] => [
				networkName(network) ?? handle,
				handle,
			],
		),
	];
	return facts.flatMap(([name, value]) => (value ? [{ name, value }] : []));
}
