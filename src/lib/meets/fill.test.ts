import { expect, it } from "vitest";

import { MeetAt, SexualPosition } from "#lib/model/users/profiles.ts";
import { HIS_PLACE } from "#lib/private-history/words.ts";
import { learnedFrom } from "./fill";

const meeting = {
	did: ["I bottomed", "Rim", "Armpits", "Leather jackets", "Stay over"],
	protection: "none" as const,
	place: HIS_PLACE,
};
const learned = (change: Partial<Parameters<typeof learnedFrom>[0]> = {}) =>
	learnedFrom({
		...{ meeting, profile: {}, tastes: {} },
		tagKeys: ["bb", "rimming", "pits", "kissing"],
		ownTags: ["Armpits", "Leather jackets"],
		...change,
	});

it("learns from a meet what nobody noted yet", () => {
	expect(learned()).toEqual([
		{ key: "sexualPosition", value: SexualPosition.Top },
		{ key: "profileTags", value: "bb" },
		{ key: "profileTags", value: "rimming" },
		{ key: "profileTags", value: "pits" },
		{ key: "tastes", value: "Leather jackets" },
		{ key: "meetAt", value: MeetAt.MyPlace },
	]);
});

it("leaves alone what is there, and says nothing against it", () => {
	expect(
		learned({
			profile: {
				sexualPosition: SexualPosition.Bottom,
				profileTags: ["condomsonly", "pits"],
				meetAt: [MeetAt.YourPlace],
			},
			tastes: { Rimming: "dislikes", "Leather jackets": "likes" },
		}),
	).toEqual([]);
});

it("knows someone versatile", () => {
	const did = ["I topped", "I bottomed"];
	expect(learned({ meeting: { ...meeting, did } })[0]).toEqual({
		...{ key: "sexualPosition", value: SexualPosition.Versatile },
	});
});
