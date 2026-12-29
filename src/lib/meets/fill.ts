import { MeetAt, SexualPosition } from "#lib/model/users/profiles.ts";
import type { Meeting } from "#lib/private-history/model.ts";
import {
	BAREBACK,
	CONDOMS,
	I_BOTTOMED,
	I_TOPPED,
	wishOfTag,
} from "#lib/private-history/words.ts";

/** Something that a meet told about him. */
export type Learned =
	| { key: "sexualPosition"; value: number }
	| { key: "meetAt"; value: number }
	| { key: "profileTags"; value: string }
	/** One of his own tags, which Grindr does not have. */
	| { key: "tastes"; value: string };

/** The place as the settings call it at first. */
export const THEIR_PLACE = "Their place";

/**
 * What a meet says about him that nobody noted yet. Nothing about health, that
 * is only for him to say.
 */
export function learnedFrom({
	meeting: { did, protection, place },
	profile,
	tastes,
	tagKeys,
	ownTags,
}: {
	meeting: Pick<Meeting, "did" | "protection" | "place">;
	profile: {
		sexualPosition?: number | null | undefined;
		profileTags?: readonly string[] | null | undefined;
		meetAt?: readonly number[] | null | undefined;
	};
	tastes: Readonly<Record<string, unknown>>;
	/** Those of Grindr. */
	tagKeys: readonly string[];
	ownTags: readonly string[];
}): Learned[] {
	const learned: Learned[] = [];
	if (!profile.sexualPosition) {
		const bottomed = did.includes(I_BOTTOMED);
		const topped = did.includes(I_TOPPED);
		if (bottomed || topped)
			learned.push({
				key: "sexualPosition",
				value:
					bottomed && topped
						? SexualPosition.Versatile
						: bottomed
							? SexualPosition.Top
							: SexualPosition.Bottom,
			});
	}
	const known = new Set(
		[...(profile.profileTags ?? []), ...Object.keys(tastes)].map(wishOfTag),
	);
	const keyOf = (wish: string) =>
		tagKeys.find((key) => wishOfTag(key) === wish);
	const add = (tag: string) => {
		const wish = wishOfTag(tag);
		if (known.has(wish)) return;
		known.add(wish);
		const key = keyOf(wish);
		const own = ownTags.find((one) => wishOfTag(one) === wish);
		if (key !== undefined) learned.push({ key: "profileTags", value: key });
		else if (own !== undefined) learned.push({ key: "tastes", value: own });
	};
	if (protection === "none" && !known.has(CONDOMS)) add(BAREBACK);
	for (const tag of did) add(tag);
	if (place === THEIR_PLACE && (profile.meetAt ?? []).length === 0)
		learned.push({ key: "meetAt", value: MeetAt.MyPlace });
	return learned;
}
