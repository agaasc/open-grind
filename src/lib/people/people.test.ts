import { expect, it } from "vitest";

import { cachedChatSchema } from "#lib/chat-cache/model.ts";
import { savedProfileSchema, thumbId } from "#lib/saved-profiles/model.ts";
import {
	mergePeople,
	PARTS,
	type People,
	peopleToShare,
	photosToShare,
	readPart,
	withPhotos,
	writeParts,
} from "./model";

const DAY = 24 * 60 * 60_000;
const NOW = 1000 * DAY;
const profile = (id: number, change = {}) =>
	savedProfileSchema.parse({
		...{ kind: "profile", id, name: `N${id}`, age: 30 },
		...{ photos: [`h${id}`], seenAt: NOW - DAY },
		...change,
	});
const chat = (profileId: number, change = {}) =>
	cachedChatSchema.parse({
		...{ kind: "chat", id: `1:${profileId}`, name: "Chat", profileId },
		...{ photo: `c${profileId}`, lastActivity: NOW - 2 * DAY },
		messages: [
			{ id: "m", at: NOW - 3 * DAY, mine: true, text: "Hello there" },
		],
		...{ headAt: null, syncedTo: 0, olderKey: null, complete: true },
		...change,
	});
const share = (change = {}): People =>
	peopleToShare({
		...{ profiles: [], chats: [], talks: new Map(), metres: () => null },
		...{ pinned: new Set<number>(), account: 1, now: NOW, ...change },
	});
const list = (...profiles: ReturnType<typeof profile>[]): People =>
	new Map(profiles.map((one) => [one.id, one]));

it("tells of favorites, those he opened, wrote with or met, and no others", () => {
	const people = share({
		profiles: [
			profile(1, { favorite: true }),
			profile(2, { info: { displayName: "x" } }),
			profile(3),
			profile(4),
			profile(5),
		],
		chats: [chat(3), chat(9)],
		pinned: new Set([4]),
	});
	expect([...people.keys()].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 9]);
});

it("knows when they wrote and how far he was, but no word of it", () => {
	const people = share({
		profiles: [profile(3)],
		chats: [chat(3)],
		talks: new Map([[3, NOW - 4 * DAY]]),
		metres: () => 812.4,
	});
	expect(people.get(3)?.contact).toEqual({
		...{ account: 1, wroteAt: NOW - 3 * DAY, talkedAt: NOW - 4 * DAY },
		...{ metres: 812, metresAt: NOW },
	});
	expect(JSON.stringify([...people])).not.toContain("Hello there");
});

it("goes there and back in parts", () => {
	const people = list(profile(1), profile(1 + PARTS), profile(2));
	const parts = writeParts(people);
	expect(parts).toHaveLength(PARTS);
	expect(readPart(parts[1]!).map(({ id }) => id)).toEqual([1, 1 + PARTS]);
	expect(readPart("[]")).toEqual([]);
	expect(readPart("broken")).toEqual([]);
	expect(
		readPart(JSON.stringify([{ kind: "new" }, profile(7)])),
	).toHaveLength(1);
});

it("joins what two devices know, and comes to the same on both", () => {
	const contact = {
		...{ account: 1, wroteAt: 5, talkedAt: null, metres: 9, metresAt: 1 },
	};
	const phone = list(profile(1, { name: "New", seenAt: NOW, contact }));
	const tablet = list(
		profile(1, {
			...{ name: "Old", info: { a: 1 }, kept: [thumbId("h1"), "gone"] },
			contact: { ...contact, wroteAt: 8, metres: 3, metresAt: 2 },
		}),
		profile(2),
	);
	const merged = mergePeople({ theirs: tablet, ours: phone, now: NOW });
	expect(merged.get(1)).toMatchObject({
		...{ name: "New", info: { a: 1 }, kept: [thumbId("h1")] },
		contact: { wroteAt: 8, metres: 3 },
	});
	expect(merged.has(2)).toBe(true);
	const back = mergePeople({ theirs: phone, ours: tablet, now: NOW });
	expect(writeParts(back)).toEqual(writeParts(merged));
});

it("forgets who no device cares about after a while", () => {
	const old = { seenAt: NOW - 130 * DAY };
	const theirs = list(
		profile(1, old),
		profile(2, { ...old, favorite: true }),
	);
	const merged = mergePeople({ theirs, ours: new Map(), now: NOW });
	expect([...merged.keys()]).toEqual([2]);
});

it("hands over small photos, and all of those who matter", () => {
	const kept = ["a", thumbId("a"), "b"];
	const people = list(
		profile(1, { photos: ["a", "b"], kept }),
		profile(2, { photos: ["a", "b"], kept, favorite: true }),
		profile(3, { photos: ["c3"] }),
	);
	const photos = photosToShare({
		people,
		chats: [chat(3, { face: "c3" })],
		...{ pinned: new Set<number>(), account: 1 },
	});
	expect(photos.map(({ id }) => id)).toEqual([
		...[thumbId("a"), "a"],
		...[thumbId("a"), "a", "b"],
		thumbId("c3"),
	]);
	expect(photos.at(-1)?.chat).toEqual([1, "face:c3"]);
	const told = withPhotos(people, new Set([thumbId("a"), thumbId("c3")]));
	expect(told.get(2)?.kept).toEqual([thumbId("a")]);
	expect(told.get(3)?.kept).toEqual([thumbId("c3")]);
});
