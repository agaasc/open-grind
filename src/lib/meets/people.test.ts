import { describe, expect, it } from "vitest";

import { meetingSchema, personSchema } from "#lib/private-history/model.ts";
import { savedProfileSchema } from "#lib/saved-profiles/model.ts";
import {
	blockedPeople,
	lastMeets,
	noRows,
	notMetFor,
	numbers,
	prospectsOf,
} from "./people";

const DAY = 24 * 60 * 60_000;
const NOW = new Date(2026, 11, 20, 12).getTime();
const person = (name: string, profileId: number | null, fields = {}) =>
	personSchema.parse({
		...{ kind: "person", id: name, profileId, name },
		...{ createdAt: 1, updatedAt: 1, ...fields },
	});
const meeting = (at: number, people: string[], fields = {}) =>
	meetingSchema.parse({
		...{ kind: "meeting", id: String(at), at, people },
		...{ createdAt: 1, updatedAt: 1, ...fields },
	});

describe("prospects", () => {
	const steps = (people: ReturnType<typeof person>[], talks = {}) =>
		prospectsOf({
			people,
			hasMet: ({ met }) => met,
			talks: new Map(
				Object.entries(talks).map(([id, days]) => [
					Number(id),
					NOW - (days as number) * DAY,
				]),
			),
			now: NOW,
		}).map(({ key, step }) => `${key} ${step}`);

	it("takes the step from him, and talking from the chat", () => {
		expect(
			steps(
				[
					person("Theo", 1, { step: "both", stepAt: NOW }),
					person("Marco", 2, { step: "like", stepAt: 5 }),
					person("James", 3, { step: "like", stepAt: 4 }),
				],
				{ 1: 1, 2: 2, 9: 3, 8: 40 },
			),
		).toEqual(["Theo both", "Marco talking", "9 talking", "James like"]);
	});

	it("leaves out a no, and whom he met unless he wants him again", () => {
		const talks = { 1: 1, 2: 1, 3: 1, 4: 1 };
		expect(
			steps(
				[
					person("No", 1, { step: "both", no: { by: "me" } }),
					person("Met", 2, { met: true }),
					person("Friend", 3, { relation: "friend" }),
					person("Again", 4, { met: true, step: "both" }),
				],
				talks,
			),
		).toEqual(["Again both"]);
	});
});

describe("those he met", () => {
	const people = [
		person("Alex", 1, { verdict: "again" }),
		person("Ben", 2, { verdict: "regular" }),
		person("Dan", 3, { verdict: "maybe" }),
	];
	const meetings = [
		meeting(NOW - 2 * DAY, ["Dan", "Ben"], { unknownPeople: 1 }),
		meeting(NOW - 30 * DAY, ["Alex"]),
		meeting(NOW - 40 * DAY, ["Dan"]),
		meeting(NOW - DAY, ["Alex"], { what: ["hi"] }),
	];
	const last = lastMeets(meetings);

	it("counts meets, and not a hi", () => {
		expect(last.get("Alex")).toEqual({
			...{ at: NOW - 30 * DAY, count: 1, sex: null },
		});
		expect(numbers({ people, meetings, now: NOW })).toEqual({
			...{ month: 1, people: 4, regulars: 1 },
		});
	});

	it("misses whom he wants again after some weeks", () => {
		const missing = (weeks: number, planned: string[] = []) =>
			notMetFor({
				...{ people, last, weeks, now: NOW },
				planned: ({ id }) => planned.includes(id),
			}).map(({ name }) => name);
		expect(missing(4)).toEqual(["Alex"]);
		expect(missing(5)).toEqual([]);
		expect(missing(4, ["Alex"])).toEqual([]);
	});
});

describe("a no", () => {
	const saved = (id: number, fields: object) =>
		savedProfileSchema.parse({
			...{ kind: "profile", id, name: `N${id}`, age: null },
			...{ photos: [], seenAt: 1, ...fields },
		});
	const blocked = blockedPeople({
		people: [person("Chris", 1)],
		blocks: [1, 5],
		saved: [
			saved(1, { blockedAt: 50 }),
			saved(2, { gone: { at: 60, blocked: true } }),
			saved(3, { gone: { at: 70, blocked: false } }),
			saved(4, {}),
		],
	});

	it("puts those whose page is here first", () => {
		expect(
			blocked.map(({ profileId, by, kept }) => [profileId, by, kept]),
		).toEqual([
			[2, "them", true],
			[1, "us", true],
			[5, "us", false],
		]);
		expect(blocked[1]?.person?.name).toBe("Chris");
	});

	it("lists each only once, the latest first", () => {
		const rows = noRows(
			[
				person("Tim", 7, { no: { by: "me", at: 5 } }),
				person("Paul", 8, { no: { by: "him", at: 9 } }),
				person("Chris", 1, { no: { by: "me", at: 10 } }),
				person("Theo", 9),
			],
			(id) => id === 1,
		);
		expect(rows.map(({ person }) => person.name)).toEqual(["Paul", "Tim"]);
	});
});
