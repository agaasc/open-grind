import { describe, expect, it } from "vitest";

import { meetingSchema, personSchema } from "./model";
import { peopleRows } from "./people";

const person = (id: string, change = {}) =>
	personSchema.parse({
		...{ kind: "person", id, profileId: 1, name: id },
		...{ createdAt: 1, updatedAt: 1, ...change },
	});
const meeting = (at: number, people: string[], change = {}) =>
	meetingSchema.parse({
		...{ kind: "meeting", id: String(at), at, people },
		did: { me: [], him: [], both: [] },
		...{ createdAt: 1, updatedAt: 1, ...change },
	});
const people = [
	person("José", { status: "met" }),
	person("Dan", { profileId: null }),
	person("Theo", { status: "dating" }),
	person("Nobody"),
	person("Old", { status: "met", archived: true }),
];
const meetings = [
	meeting(400, ["Dan"]),
	meeting(300, ["Theo"], { stars: 5 }),
	meeting(200, ["Theo"], { stars: 4, note: "Brought wine" }),
];
const names = (change = {}) =>
	peopleRows({
		...{ people, meetings, filter: "all" as const },
		...{ query: "", archived: false, ...change },
	}).map((row) => row.person.name);

describe("the list of people", () => {
	it("puts the last met first and leaves out who has nothing", () => {
		expect(names()).toEqual(["Dan", "Theo", "José"]);
	});

	it("keeps the archive apart", () => {
		expect(names({ archived: true })).toEqual(["Old"]);
	});

	it("finds names without accents and words of a meeting", () => {
		expect(names({ query: "jose" })).toEqual(["José"]);
		expect(names({ query: "WINE" })).toEqual(["Theo"]);
	});

	it("tells apart who is linked, not linked, and gone from Grindr", () => {
		expect(names({ filter: "linked" })).toEqual(["Theo", "José"]);
		expect(names({ filter: "noProfile" })).toEqual(["Dan"]);
		const isGone = (profileId: number) => profileId === 1;
		expect(names({ filter: "linked", isGone })).toEqual([]);
		expect(names({ isGone })).toHaveLength(3);
	});

	it("filters by status and counts the meetings", () => {
		const [row] = peopleRows({
			...{ people, meetings, filter: "dating" },
			...{ query: "", archived: false },
		});
		expect(row).toMatchObject({ meetings: 2, last: 300, stars: 4.5 });
	});
});
