/**
 * Records of the version before the Meets tab, read as those of today. It
 * happens wherever records are read, so an old backup and another device that
 * has not been updated yet come through here as well.
 */
import {
	HIS_PLACE,
	I_BOTTOMED,
	I_TOPPED,
	LIKE,
	THEIR_PLACE_BEFORE,
	VERSION,
	wishOfTag,
} from "./words.ts";

type Fields = Record<string, unknown>;

const isFields = (value: unknown): value is Fields =>
	typeof value === "object" && value !== null && !Array.isArray(value);

const strings = (value: unknown): string[] =>
	Array.isArray(value)
		? value.filter((one): one is string => typeof one === "string")
		: [];

const isOneOf = (value: unknown, kinds: readonly string[]) =>
	typeof value === "string" && kinds.includes(value);

/** Only what was there and is written differently now. */
function kept(record: Fields, names: readonly string[]): Fields {
	const there = names.filter((name) => record[name] !== undefined);
	return there.length === 0
		? {}
		: {
				before: Object.fromEntries(
					there.map((name) => [name, record[name]]),
				),
			};
}

const without = (record: Fields, names: readonly string[]): Fields =>
	Object.fromEntries(
		Object.entries(record).filter(([name]) => !names.includes(name)),
	);

/**
 * A moment later than the old one, so that it replaces it in the folder, but
 * never what was changed on another device since.
 */
const later = ({ updatedAt }: Fields): Fields =>
	typeof updatedAt === "number" ? { updatedAt: updatedAt + 1 } : {};

export const isOld = (record: unknown): record is Fields =>
	isFields(record) &&
	isOneOf(record["kind"], ["person", "meeting", "settings"]) &&
	(typeof record["v"] !== "number" || record["v"] < VERSION);

function person(old: Fields): Fields {
	const names = ["status", "statusAt", "reason"];
	const status = old["status"];
	const at = old["statusAt"] ?? null;
	const relation = old["relation"] ?? null;
	return {
		...without(old, names),
		...kept(old, [...names, "relation"]),
		...(status === "met" ? { met: true, metAt: at } : {}),
		// Whether they are talking is seen in their chat.
		...(status === "prospective" ? { step: "like", stepAt: at } : {}),
		...(status === "dating" && relation !== "partner"
			? { relation: "dating" }
			: {}),
		...(status === "notForMe" || status === "notIntoMe"
			? {
					no: {
						by: status === "notForMe" ? "me" : "him",
						reason: old["reason"] ?? null,
						at,
					},
				}
			: {}),
	};
}

const isTop = (tag: string) => tag.toLowerCase() === "topping";
const isBottom = (tag: string) => tag.toLowerCase() === "bottoming";

/** One list, in which only who was top and who was bottom has to be said. */
function together(did: unknown): string[] {
	if (!isFields(did)) return strings(did);
	const mine = strings(did["me"]).map((tag) =>
		isTop(tag) ? I_TOPPED : isBottom(tag) ? I_BOTTOMED : tag,
	);
	const his = strings(did["him"]).map((tag) =>
		isTop(tag) ? I_BOTTOMED : isBottom(tag) ? I_TOPPED : tag,
	);
	return [...new Set([...mine, ...his, ...strings(did["both"])])];
}

/** Only the name that was there from the start, not one of his own. */
const placeNow = (place: unknown): unknown =>
	place === THEIR_PLACE_BEFORE ? HIS_PLACE : place;

const WHAT = { hookup: "sex", date: "date", hi: "hi" } as const;

function meeting(old: Fields): Fields {
	const type = old["type"];
	return {
		...without(old, ["type"]),
		...kept(old, ["type", "did", "place"]),
		// All of them were hookups before there was a choice.
		what: [type === "date" || type === "hi" ? WHAT[type] : WHAT.hookup],
		did: together(old["did"]),
		...(old["place"] === undefined
			? {}
			: { place: placeNow(old["place"]) }),
	};
}

/** The two tags that now say who did it, in the place of those that did not. */
function groups(old: unknown): unknown {
	if (!Array.isArray(old)) return old;
	return old.map((group: unknown) =>
		isFields(group)
			? {
					...group,
					tags: [
						...new Set(
							strings(group["tags"]).map((tag) =>
								isTop(tag)
									? I_TOPPED
									: isBottom(tag)
										? I_BOTTOMED
										: tag,
							),
						),
					],
				}
			: group,
	);
}

function settings(old: Fields): Fields {
	return {
		...without(old, ["myKinks"]),
		...kept(old, ["myKinks", "tagGroups", "places", "startPlace"]),
		...(old["tagGroups"] === undefined
			? {}
			: { tagGroups: groups(old["tagGroups"]) }),
		...(old["places"] === undefined
			? {}
			: { places: strings(old["places"]).map(placeNow) }),
		...(old["startPlace"] === undefined
			? {}
			: { startPlace: placeNow(old["startPlace"]) }),
		wishes: Object.fromEntries(
			strings(old["myKinks"]).map((tag) => [wishOfTag(tag), LIKE]),
		),
	};
}

export function upgrade(old: Fields): Fields {
	const now =
		old["kind"] === "person"
			? person(old)
			: old["kind"] === "meeting"
				? meeting(old)
				: settings(old);
	return { ...now, ...later(old), v: VERSION };
}
