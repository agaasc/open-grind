import { describe, expect, it } from "vitest";

import { MeetAt, SexualPosition } from "#lib/model/users/profiles.ts";
import { BAREBACK, CONDOMS, wishOfTag } from "#lib/private-history/words.ts";
import {
	COMES,
	DISTANCE,
	HOSTS,
	knownFrom,
	matchOf,
	type OfProfile,
	wishesFromOwn,
	wishOfHealth,
	wishOfPosition,
} from "./match";

const NOW = 1_800_000_000_000;
const DAY = 24 * 60 * 60_000;
const { Top, VersTop, Bottom, Versatile, VersBottom } = SexualPosition;
const [NEVER, RATHER_NOT, , LIKE, MUST] = [0, 1, 2, 3, 4] as const;

const levels = {
	[wishOfPosition(Top)]: LIKE,
	[wishOfPosition(VersTop)]: LIKE,
	[wishOfPosition(Bottom)]: RATHER_NOT,
	[BAREBACK]: MUST,
	[CONDOMS]: NEVER,
	[wishOfTag("kissing")]: LIKE,
	[wishOfTag("pits")]: LIKE,
	[wishOfTag("feet")]: LIKE,
	[HOSTS]: LIKE,
	[DISTANCE]: LIKE,
};
const james: OfProfile = {
	sexualPosition: VersTop,
	profileTags: ["bb", "kissing", "pits"],
	meetAt: [MeetAt.YourPlace],
};
const of = (
	profile: OfProfile,
	{
		metres = 3000,
		wishes = levels,
		...more
	}: {
		metres?: number | null;
		wishes?: Record<string, number>;
	} & Partial<Parameters<typeof knownFrom>[0]> = {},
) =>
	matchOf(knownFrom({ profile, metres, now: NOW, ...more }), {
		levels: wishes,
		km: 5,
	});

describe("the percentage", () => {
	it("is that of the example in the plan", () => {
		expect(of(james)).toMatchObject({ points: 7, of: 8, percent: 88 });
		expect(
			of({
				...james,
				profileTags: ["condomsonly", "kissing", "pits"],
				meetAt: [MeetAt.MyPlace],
			}),
		).toMatchObject({ points: 5, of: 8, percent: 63 });
	});

	it("says why, what fits first and what matters most before that", () => {
		const { reasons } = of(james)!;
		expect(reasons[0]).toEqual({ key: BAREBACK, level: MUST, fits: true });
		expect(reasons.at(-1)).toEqual({
			...{ key: HOSTS, level: LIKE, fits: false },
		});
	});

	it("waits until enough is known", () => {
		expect(of({ ...james, sexualPosition: null })).toBeNull();
		expect(of({ ...james, profileTags: ["kissing"] })).toBeNull();
		expect(of({ ...james, profileTags: ["bb"] })).toBeNull();
		expect(of({ ...james, profileTags: ["bb", "oral"] })).not.toBeNull();
		expect(of(james, { wishes: {} })).toBeNull();
	});

	it("leaves out what nobody said, and counts a position only once", () => {
		expect(of({ ...james, meetAt: [] }, { metres: null })).toMatchObject({
			...{ points: 6, of: 6, percent: 100 },
		});
		const wishes = { [wishOfPosition(Top)]: LIKE, [BAREBACK]: LIKE };
		expect(
			of({ ...james, sexualPosition: Versatile }, { wishes }),
		).toMatchObject({ points: 1, of: 2 });
		expect(
			of(
				{ ...james, sexualPosition: Top },
				{ wishes: { [wishOfPosition(Bottom)]: NEVER } },
			),
		).toMatchObject({ points: 3, of: 3 });
	});

	it("takes the better of two ways he is fine with", () => {
		const both = { ...james, profileTags: ["bb", "condoms", "kissing"] };
		expect(of(both)?.reasons[0]).toEqual({
			...{ key: BAREBACK, level: MUST, fits: true },
		});
		const places = { ...james, meetAt: [MeetAt.MyPlace, MeetAt.YourPlace] };
		expect(
			of(places, { wishes: { [HOSTS]: NEVER, [COMES]: LIKE } }),
		).toMatchObject({ points: 1, of: 1 });
	});

	it("believes his own notes and words more than the profile", () => {
		expect(
			of(james, { tastes: { Armpits: "dislikes", Feet: "likes" } }),
		).toMatchObject({ points: 7, of: 9 });
		expect(of(james, { dislikes: ["kissing"] })?.points).toBe(6);
		const silent = { sexualPosition: Top, profileTags: ["oral"] };
		expect(
			of(silent, { tastes: { Bareback: "dislikes" } })?.reasons[0],
		).toMatchObject({ key: expect.any(String) as string });
		expect(
			of(silent, { tastes: { Bareback: "dislikes" } })?.reasons.find(
				({ fits }) => !fits,
			)?.key,
		).toBe(CONDOMS);
	});

	it("counts health only where it matters very much", () => {
		const prep = { ...james, hivStatus: 2, lastTestedDate: NOW - 90 * DAY };
		const wish = (level: number, health: "prep" | "tested") =>
			of(prep, { wishes: { ...levels, [wishOfHealth(health)]: level } });
		expect(wish(LIKE, "prep")).toMatchObject({ points: 7, of: 8 });
		expect(wish(MUST, "prep")).toMatchObject({ points: 10, of: 11 });
		expect(wish(MUST, "tested")).toMatchObject({ points: 10, of: 11 });
		expect(
			of(
				{ ...prep, lastTestedDate: NOW - 400 * DAY },
				{ wishes: { ...levels, [wishOfHealth("tested")]: MUST } },
			),
		).toMatchObject({ points: 7, of: 11 });
	});
});

it("starts from the own profile, and keeps what was set", () => {
	const own = {
		sexualPosition: Bottom,
		profileTags: ["bb", "feet"],
		meetAt: [MeetAt.YourPlace],
	};
	expect(wishesFromOwn(own, { [wishOfTag("feet")]: MUST })).toEqual({
		[wishOfPosition(Top)]: LIKE,
		[wishOfPosition(VersTop)]: LIKE,
		[wishOfPosition(Versatile)]: LIKE,
		[BAREBACK]: LIKE,
		[wishOfTag("feet")]: MUST,
		[HOSTS]: LIKE,
	});
	expect(Object.keys(wishesFromOwn({ sexualPosition: Top }, {}))).toContain(
		wishOfPosition(VersBottom),
	);
});
