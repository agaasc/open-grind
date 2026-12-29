import type {
	DetailChanges,
	DetailKey,
	GivenDetails,
	OwnDetails,
} from "#lib/details/model.ts";
import {
	HealthPractice,
	HivStatus,
	LookingFor,
	MeetAt,
	RelationshipStatus,
	SexualPosition,
} from "#lib/model/users/profiles.ts";
import type { Found } from "./read";

/** Something he says of himself, and the message that says it. */
export type Told = Pick<Found, "what" | "value"> & {
	said: string;
	/** Ours before it, when he only answered. */
	question: string | null;
	when: number;
};

export type Suggestion = {
	id: string;
	key: DetailKey;
	value: number | string;
	said: string;
	question: string | null;
	health: boolean;
	/** Ours that it would take the place of. */
	instead: number | null;
};

/** Which field of a profile it is for, and what that holds. */
const FIELDS: Partial<
	Record<Found["what"], { key: DetailKey; values: Record<string, number> }>
> = {
	role: {
		key: "sexualPosition",
		values: {
			Top: SexualPosition.Top,
			Bottom: SexualPosition.Bottom,
			Versatile: SexualPosition.Versatile,
			"Vers Bottom": SexualPosition.VersBottom,
			"Vers Top": SexualPosition.VersTop,
			Side: SexualPosition.Side,
		},
	},
	relation: {
		key: "relationshipStatus",
		values: {
			Single: RelationshipStatus.Single,
			Partnered: RelationshipStatus.Partnered,
			Married: RelationshipStatus.Married,
			"Open relationship": RelationshipStatus.OpenRelationship,
		},
	},
	hiv: {
		key: "hivStatus",
		values: {
			Negative: HivStatus.Negative,
			"Negative, on PrEP": HivStatus.NegativeOnPrep,
			Positive: HivStatus.Positive,
			"Positive, undetectable": HivStatus.PositiveUndetectable,
		},
	},
	health: {
		key: "sexualHealth",
		values: {
			DoxyPEP: HealthPractice.DoxyPEP,
			PrEP: HealthPractice.PrEP,
		},
	},
	meet: {
		key: "meetAt",
		values: { "My place": MeetAt.MyPlace, "Your place": MeetAt.YourPlace },
	},
	seeks: {
		key: "lookingFor",
		values: {
			Chat: LookingFor.Chat,
			Dates: LookingFor.Dates,
			Friends: LookingFor.Friends,
			Relationship: LookingFor.Relationship,
			Hookups: LookingFor.Hookups,
		},
	},
};
const SAFE_TAGS: Record<string, readonly string[]> = {
	Bareback: ["bb"],
	Condoms: ["condomsonly", "safersex", "condoms"],
};
const ALL_SAFE_TAGS = Object.values(SAFE_TAGS).flat();
/** Several can be true, for the others his last word counts. */
const SEVERAL: readonly DetailKey[] = [
	"profileTags",
	"sexualHealth",
	"lookingFor",
];
const HEALTH: readonly DetailKey[] = ["sexualHealth", "hivStatus"];
/** What people change, so a later word may be right. */
export const CHANGES: readonly DetailKey[] = [
	"sexualPosition",
	"relationshipStatus",
];
const YEAR_MS = 365 * 24 * 60 * 60 * 1000;

/** A profile, as far as it is known. */
export type OnProfile = { [Key in DetailKey]?: GivenDetails[Key] | null };

type Meant = { key: DetailKey; value: number | string; told: Told };

function meantBy(
	told: Told,
	{ tags, now }: { tags: ReadonlySet<string>; now: number },
): Meant | null {
	const { what, value } = told;
	const field = FIELDS[what];
	if (field !== undefined) {
		const meant = field.values[value];
		return meant === undefined
			? null
			: { key: field.key, value: meant, told };
	}
	switch (what) {
		case "tag":
			return tags.has(value) ? { key: "profileTags", value, told } : null;
		case "safe": {
			const tag = SAFE_TAGS[value]?.find((one) => tags.has(one));
			return tag === undefined
				? null
				: { key: "profileTags", value: tag, told };
		}
		case "height":
			return { key: "height", value: Number(value), told };
		case "weight":
			return { key: "weight", value: Number(value) * 1000, told };
		case "age":
			return now - told.when > YEAR_MS
				? null
				: { key: "age", value: Number(value), told };
		default:
			return null;
	}
}

const isEmpty = (value: unknown): boolean =>
	value === null ||
	value === undefined ||
	value === "" ||
	(Array.isArray(value) && value.length === 0);

/** What he told that neither his profile nor we have. */
export function suggestionsFrom({
	told,
	theirs,
	ours: { given, at, passed = [] },
	tags,
	now,
}: {
	/** Oldest first. */
	told: readonly Told[];
	/** As Grindr has him, null when that is not known. */
	theirs: OnProfile | null;
	ours: Pick<OwnDetails, "given" | "at" | "passed">;
	/** Those that Grindr has. */
	tags: ReadonlySet<string>;
	now: number;
}): Suggestion[] {
	const meant = new Map<string, Meant>();
	for (const one of told) {
		if (one.what === "not") {
			meant.delete(`profileTags:${one.value}`);
			continue;
		}
		const found = meantBy(one, { tags, now });
		if (found === null) continue;
		const { key, value } = found;
		for (const [id, before] of meant)
			if (
				before.key === key &&
				(!SEVERAL.includes(key) ||
					(one.what === "safe" &&
						ALL_SAFE_TAGS.includes(String(before.value))))
			)
				meant.delete(id);
		meant.set(`${key}:${value}`, found);
	}
	const has = (key: DetailKey): unknown => given[key] ?? theirs?.[key];
	const suggestions: Suggestion[] = [];
	for (const [id, { key, value, told: from }] of meant) {
		if (passed.includes(id)) continue;
		const holds = has(key);
		let instead: number | null = null;
		if (Array.isArray(holds) && SEVERAL.includes(key)) {
			if (holds.includes(value as never)) continue;
			if (
				ALL_SAFE_TAGS.includes(String(value)) &&
				holds.some((one) => ALL_SAFE_TAGS.includes(String(one)))
			)
				continue;
		} else if (!isEmpty(holds)) {
			const own = given[key];
			if (
				!CHANGES.includes(key) ||
				typeof own !== "number" ||
				own === value ||
				from.when <= (at[key] ?? 0)
			)
				continue;
			instead = own;
		}
		suggestions.push({
			...{ id, key, value, instead },
			...{ said: from.said, question: from.question },
			health: HEALTH.includes(key),
		});
	}
	return suggestions.sort(
		(a, b) => ORDER.indexOf(a.key) - ORDER.indexOf(b.key),
	);
}

const ORDER: readonly DetailKey[] = [
	"sexualPosition",
	"profileTags",
	"meetAt",
	"lookingFor",
	"relationshipStatus",
	"age",
	"height",
	"weight",
	"hivStatus",
	"sexualHealth",
];

const LISTS: readonly DetailKey[] = [...SEVERAL, "meetAt"];

/** What to give him. What his profile lists already stays in the list. */
export function changesFrom({
	suggestions,
	theirs,
	given,
}: {
	suggestions: readonly Suggestion[];
	theirs: OnProfile | null;
	given: OwnDetails["given"];
}): DetailChanges {
	const changes: Record<string, unknown> = {};
	for (const { key, value } of suggestions) {
		if (!LISTS.includes(key)) {
			changes[key] = value;
			continue;
		}
		const before = (changes[key] ??
			given[key] ??
			theirs?.[key] ??
			[]) as unknown[];
		changes[key] = [...before, value];
	}
	return changes as DetailChanges;
}
