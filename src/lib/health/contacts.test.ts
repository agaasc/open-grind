import { describe, expect, it } from "vitest";

import { type Meeting, meetingSchema } from "#lib/private-history/model.ts";
import { contactsOf, lastResults, marksOf } from "./contacts";
import type { TestDay, WithId } from "./model";
import { DAY } from "./rules";

const day = new Date("2026-12-22T12:00").getTime();
const test = (change: Partial<TestDay> = {}): WithId<TestDay> => ({
	...{ id: "t", kind: "testDay", day, stage: null, symptomDays: 0 },
	results: [
		{ test: "gonorrhea", site: "throat", result: "positive", load: "" },
		{ test: "gonorrhea", site: "ass", result: "negative", load: "" },
	],
	...{ treatment: "", waitUntil: null, informed: [] },
	...change,
});
const meeting = (id: string, daysAgo: number, change: Partial<Meeting> = {}) =>
	meetingSchema.parse({
		...{ kind: "meeting", id, at: day - daysAgo * DAY },
		...{ people: ["leo"], protection: "condom" },
		...{ createdAt: 0, updatedAt: 0, ...change },
	});

describe("whom to inform", () => {
	it("has everyone of the last 60 days once, with the last time", () => {
		const contacts = contactsOf({
			test: test({ informed: ["sam"] }),
			meetings: [
				meeting("a", 50, { protection: "none" }),
				meeting("b", 3, { people: ["leo", "sam"] }),
				meeting("c", 61, { people: ["max"] }),
				meeting("d", 5, { people: [], unknownPeople: 1 }),
				meeting("e", 1, { what: ["date"], people: ["tim"] }),
			],
		});
		expect(contacts.map(({ id }) => id)).toEqual(["leo", "sam", "meet:d"]);
		expect(contacts[0]).toMatchObject({
			...{ at: day - 3 * DAY, bareback: true, informed: false },
		});
		expect(contacts[1]!.informed).toBe(true);
	});

	it("counts sex after the test, until he could not pass it on", () => {
		const meetings = [
			meeting("a", -2),
			meeting("b", -9, { people: ["x"] }),
		];
		const waitUntil = day + 7 * DAY;
		expect(
			contactsOf({ test: test({ waitUntil }), meetings }).map(
				({ id }) => id,
			),
		).toEqual(["leo"]);
	});

	it("says nobody while the stage of syphilis is open", () => {
		const syphilis = test({
			results: [
				{ test: "syphilis", site: null, result: "positive", load: "" },
			],
		});
		const meetings = [meeting("a", 80)];
		expect(contactsOf({ test: syphilis, meetings })).toEqual([]);
		expect(
			contactsOf({ test: { ...syphilis, stage: "primary" }, meetings }),
		).toHaveLength(1);
	});

	it("marks who does not know before who does", () => {
		const meetings = [meeting("a", 3)];
		const marks = marksOf({
			tests: [
				{ ...test({ informed: ["leo"] }), id: "old" },
				{ ...test(), id: "new" },
			],
			...{ meetings, now: day + DAY },
		});
		expect(marks.get("leo")).toMatchObject({ kind: "inform", test: "new" });
		expect(
			marksOf({ tests: [test()], meetings, now: day + 91 * DAY }).size,
		).toBe(0);
	});
});

describe("the last results", () => {
	it("takes each from the day it was tested last, the worst of its places", () => {
		const result = (name: string, value: "negative" | "positive") => ({
			...{ test: name, site: null, result: value, load: "" },
		});
		const last = lastResults([
			test({
				day: day - 90 * DAY,
				results: [
					result("hiv", "negative"),
					result("kidneys", "negative"),
				],
			}),
			test({ results: [...test().results, result("hiv", "negative")] }),
		]);
		expect(
			last.map(({ test: name, result, day: on }) => [
				...[name, result, on === day],
			]),
		).toEqual([
			["gonorrhea", "positive", true],
			["hiv", "negative", true],
			["kidneys", "negative", false],
		]);
	});
});
