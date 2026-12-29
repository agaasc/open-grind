/** How well someone fits what he is into. All of it stays on the phone. */
import { MeetAt, SexualPosition } from "#lib/model/users/profiles.ts";
import {
	BAREBACK,
	CONDOMS,
	DONT_CARE,
	LIKE,
	wishOfTag,
} from "#lib/private-history/words.ts";

export const HOSTS = "hosts";
export const COMES = "comes";
export const DISTANCE = "distance";
export const healthWishes = ["prep", "tested", "status"] as const;
export type HealthWish = (typeof healthWishes)[number];
export const wishOfHealth = (health: HealthWish): string => `health:${health}`;
export const wishOfPosition = (position: number): string =>
	`position:${position}`;
/** In the order of the sliders. */
export const positions = [
	SexualPosition.Top,
	SexualPosition.VersTop,
	SexualPosition.Versatile,
	SexualPosition.VersBottom,
	SexualPosition.Bottom,
	SexualPosition.Side,
] as const;

const MUST = 4;
const NEVER = 0;
/** A dealbreaker pulls hard. */
const weightOf = (level: number): number =>
	level === MUST || level === NEVER ? 3 : 1;

/** What is known of him. Null or missing where nobody said anything. */
export type KnownOfHim = {
	position: number | null;
	/** One or both of BAREBACK and CONDOMS. */
	safe: ReadonlySet<string> | null;
	/** One or both of HOSTS and COMES, or none of them. */
	places: ReadonlySet<string> | null;
	metres: number | null;
	/** By their wish, and whether he likes it. */
	tags: ReadonlyMap<string, boolean>;
	health: Readonly<Partial<Record<HealthWish, boolean>>>;
};

export type Wishes = {
	levels: Readonly<Record<string, number>>;
	/** The farthest he would go. */
	km: number;
};

export type Reason = {
	/** The wish it is about. */
	key: string;
	level: number;
	fits: boolean;
};
export type Match = {
	/** Of 100. */
	percent: number;
	points: number;
	of: number;
	/** Those that count most first, and what fits before what does not. */
	reasons: Reason[];
};

/** Of several ways for one thing, such as his position, only one counts. */
function oneOf({
	keys,
	his,
	level,
}: {
	keys: readonly string[];
	his: ReadonlySet<string>;
	level: (key: string) => number;
}): Reason | null {
	const best = (
		of: readonly string[],
		better: (a: number, b: number) => boolean,
	) =>
		of.reduce<string | null>(
			(found, key) =>
				found === null || better(level(key), level(found))
					? key
					: found,
			null,
		);
	const higher = (a: number, b: number) => a > b;
	const lower = (a: number, b: number) => a < b;
	const done = best(
		keys.filter((key) => his.has(key)),
		higher,
	);
	if (done !== null && level(done) !== DONT_CARE)
		return {
			...{ key: done, level: level(done) },
			fits: level(done) > DONT_CARE,
		};
	const others = keys.filter((key) => !his.has(key));
	const missed = best(others, higher);
	if (missed !== null && level(missed) > DONT_CARE)
		return { key: missed, level: level(missed), fits: false };
	const avoided = best(others, lower);
	if (avoided !== null && level(avoided) < DONT_CARE)
		return { key: avoided, level: level(avoided), fits: true };
	return null;
}

/**
 * Null while too little is known: his position, condom or bareback, and at
 * least one thing that he is into.
 */
export function matchOf(his: KnownOfHim, { levels, km }: Wishes): Match | null {
	if (
		his.position === null ||
		his.safe === null ||
		![...his.tags.values()].includes(true)
	)
		return null;
	const level = (key: string) => levels[key] ?? DONT_CARE;
	const reasons = [
		oneOf({
			keys: positions.map(wishOfPosition),
			his: new Set([wishOfPosition(his.position)]),
			level,
		}),
		oneOf({ keys: [BAREBACK, CONDOMS], his: his.safe, level }),
		his.places === null
			? null
			: oneOf({ keys: [HOSTS, COMES], his: his.places, level }),
		...(his.metres === null
			? []
			: [
					{
						...{ key: DISTANCE, level: level(DISTANCE) },
						has: his.metres <= km * 1000,
					},
				]
		)
			.concat(
				[...his.tags].map(([key, has]) => ({
					key,
					level: level(key),
					has,
				})),
				healthWishes.flatMap((health) => {
					const has = his.health[health];
					const key = wishOfHealth(health);
					const wanted = level(key);
					// It counts only where it matters very much to him.
					return has === undefined || ![MUST, NEVER].includes(wanted)
						? []
						: [{ key, level: wanted, has }];
				}),
			)
			.filter((one) => one.level !== DONT_CARE)
			.map(({ key, level: wanted, has }) => ({
				...{ key, level: wanted },
				fits: wanted > DONT_CARE === has,
			})),
	].filter((reason) => reason !== null);
	const sum = (of: readonly Reason[]) =>
		of.reduce((total, reason) => total + weightOf(reason.level), 0);
	const all = sum(reasons);
	if (all === 0) return null;
	const points = sum(reasons.filter(({ fits }) => fits));
	return {
		...{ points, of: all, percent: Math.round((points / all) * 100) },
		reasons: reasons.toSorted(
			(a, b) =>
				Number(b.fits) - Number(a.fits) ||
				weightOf(b.level) - weightOf(a.level),
		),
	};
}

/** The parts of a profile that matter here. */
export type OfProfile = {
	sexualPosition?: number | null | undefined;
	profileTags?: readonly string[] | null | undefined;
	meetAt?: readonly number[] | null | undefined;
	hivStatus?: number | null | undefined;
	sexualHealth?: readonly number[] | null | undefined;
	lastTestedDate?: number | null | undefined;
};

const TESTED_WITHIN_MS = 183 * 24 * 60 * 60_000;
const ON_PREP = { hiv: 2, practice: 3 };

export function knownFrom({
	profile,
	tastes = {},
	dislikes = [],
	metres,
	now,
	prepPractice = ON_PREP.practice,
}: {
	profile: OfProfile;
	/** What he noted himself about him, by the name of the tag. */
	tastes?: Readonly<Record<string, "likes" | "dislikes">>;
	/** Tags of which he wrote that they are not for him. */
	dislikes?: readonly string[];
	metres: number | null;
	now: number;
	prepPractice?: number;
}): KnownOfHim {
	const said = new Map<string, boolean>();
	for (const tag of profile.profileTags ?? []) said.set(wishOfTag(tag), true);
	for (const tag of dislikes) said.set(wishOfTag(tag), false);
	for (const [tag, taste] of Object.entries(tastes))
		said.set(wishOfTag(tag), taste === "likes");
	const safe = new Set(
		[BAREBACK, CONDOMS].filter((way) => said.get(way) === true),
	);
	// Who does not want the one does the other.
	if (safe.size === 0 && said.get(BAREBACK) === false) safe.add(CONDOMS);
	if (safe.size === 0 && said.get(CONDOMS) === false) safe.add(BAREBACK);
	const meetAt = profile.meetAt ?? [];
	const health: KnownOfHim["health"] = {
		...(profile.hivStatus ? { status: true } : {}),
		...(profile.hivStatus === ON_PREP.hiv ||
		profile.sexualHealth?.includes(prepPractice)
			? { prep: true }
			: {}),
		...(profile.lastTestedDate
			? { tested: now - profile.lastTestedDate <= TESTED_WITHIN_MS }
			: {}),
	};
	return {
		position: profile.sexualPosition ?? null,
		safe: safe.size === 0 ? null : safe,
		places:
			meetAt.length === 0
				? null
				: new Set([
						...(meetAt.includes(MeetAt.MyPlace) ? [HOSTS] : []),
						...(meetAt.includes(MeetAt.YourPlace) ? [COMES] : []),
					]),
		metres,
		tags: new Map(
			[...said].filter(([key]) => key !== BAREBACK && key !== CONDOMS),
		),
		health,
	};
}

const { Top, Bottom, Versatile, VersBottom, VersTop, Side } = SexualPosition;
/** Who fits someone of this position. */
const FITTING: Record<number, readonly number[]> = {
	[Top]: [Bottom, VersBottom, Versatile],
	[VersTop]: [Bottom, VersBottom, Versatile],
	[Versatile]: [VersTop, Versatile, VersBottom],
	[VersBottom]: [Top, VersTop, Versatile],
	[Bottom]: [Top, VersTop, Versatile],
	[Side]: [Side],
};

/** A start from his own profile. What he set already stays as it is. */
export function wishesFromOwn(
	own: OfProfile,
	levels: Readonly<Record<string, number>>,
): Record<string, number> {
	const liked = [
		...(FITTING[own.sexualPosition ?? 0] ?? []).map(wishOfPosition),
		...(own.profileTags ?? []).map(wishOfTag),
		...(own.meetAt?.includes(MeetAt.MyPlace) ? [COMES] : []),
		...(own.meetAt?.includes(MeetAt.YourPlace) ? [HOSTS] : []),
	];
	return {
		...levels,
		...Object.fromEntries(
			liked
				.filter((key) => (levels[key] ?? DONT_CARE) === DONT_CARE)
				.map((key) => [key, LIKE]),
		),
	};
}
