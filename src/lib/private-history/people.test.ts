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
		...{ createdAt: 1, updatedAt: 1, ...change },
	});
const people = [
	person("José", { met: true }),
	person("Dan", { profileId: null }),
	person("Theo", { relation: "dating" }),
	person("Nobody"),
	person("Old", { met: true, archived: true }),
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

	it("counts the meetings and the stars", () => {
		const [row] = peopleRows({
			...{ people, meetings, filter: "all" },
			...{ query: "theo", archived: false },
		});
		expect(row).toMatchObject({ meetings: 2, last: 300, stars: 4.5 });
	});
});
