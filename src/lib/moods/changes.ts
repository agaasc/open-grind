import type { Profile } from "#lib/model/users/profiles.ts";
import { deepEqual } from "#lib/util/deep-equal.ts";
import { type Looks, looksOf, restOf } from "./model";

const PARTS = [
	"photos",
	"displayName",
	"sexualPosition",
	"aboutMe",
	"profileTags",
	"lookingFor",
] as const;
export type MoodPart = (typeof PARTS)[number];

const plain = (value: unknown): unknown => {
	if (Array.isArray(value)) return value.toSorted();
	return typeof value === "string" ? value.trim() : value;
};

/** What using it would change, and what it leaves as it is. */
export function moodChanges(
	looks: Looks,
	profile: Profile,
): { changed: MoodPart[]; same: MoodPart[]; rest: string[] } {
	const now = looksOf(profile);
	const stays = (part: MoodPart) =>
		part === "photos"
			? looks.photos.length === 0 || deepEqual(looks.photos, now.photos)
			: deepEqual(plain(looks[part]), plain(now[part]));
	const before = restOf(profile);
	const json = (value: unknown) => JSON.stringify(plain(value) ?? null);
	return {
		changed: PARTS.filter((part) => !stays(part)),
		same: PARTS.filter(stays),
		rest: Object.entries(looks.rest ?? {})
			.filter(([key, value]) => json(value) !== json(before[key]))
			.map(([key]) => key),
	};
}
