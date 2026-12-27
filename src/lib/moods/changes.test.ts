import { describe, expect, it } from "vitest";

import type { Profile } from "#lib/model/users/profiles.ts";
import { moodChanges } from "./changes";
import { looksOf, restOf } from "./model";

const profile = {
	displayName: "Alex",
	aboutMe: "Hello",
	sexualPosition: 3,
	lookingFor: [2, 3],
	profileTags: ["flip"],
	medias: [{ mediaHash: "a" }, { mediaHash: "b" }],
	age: 40,
	genders: null,
	pronouns: [1],
	vaccines: null,
	socialNetworks: { instagram: { userId: "alex" }, twitter: null },
} as unknown as Profile;
const looks = looksOf(profile);

describe("what a mood changes", () => {
	it("is nothing when all is the same in another order", () => {
		const same = { ...looks, photos: [], lookingFor: [3, 2] };
		const found = moodChanges({ ...same, rest: restOf(profile) }, profile);
		expect(found).toMatchObject({ changed: [], rest: [] });
	});

	it("names what differs, also the order of the photos", () => {
		const mood = {
			...looks,
			...{ photos: ["b", "a"], displayName: "Lex" },
			rest: { ...restOf(profile), age: 38 },
		};
		expect(moodChanges(mood, profile)).toEqual({
			changed: ["photos", "displayName"],
			same: ["sexualPosition", "aboutMe", "profileTags", "lookingFor"],
			rest: ["age"],
		});
	});
});
