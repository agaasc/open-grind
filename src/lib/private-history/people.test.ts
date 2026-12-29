import { describe, expect, it } from "vitest";

import { meetingSchema, personSchema } from "./model";
import { type MetFilter, metRows, peopleRows } from "./people";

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
		...{ people, meetings },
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

	it("counts the meetings and the stars", () => {
		const [row] = peopleRows({
			...{ people, meetings },
			...{ query: "theo", archived: false },
		});
		expect(row).toMatchObject({ meetings: 2, last: 300, stars: 4.5 });
	});
});

describe("those he met", () => {
	const hi = meeting(500, ["Hi"], { what: ["hi"] });
	const everyone = [
		person("Theo", { verdict: "again" }),
		person("Dan", { profileId: null }),
		person("Hi", { profileId: 2 }),
		person("Like", { profileId: 3, step: "like" }),
		person("Friend", { profileId: 4, relation: "friend" }),
		person("Never", { profileId: 5, verdict: "never" }),
	];
	const who = (filter: MetFilter, leftOut: string[] = []) =>
		metRows({
			...{ people: everyone, meetings: [hi, ...meetings], filter },
			...{ query: "", archived: false },
			hasMet: ({ verdict }) => verdict !== null,
			isLeftOut: ({ id }) => leftOut.includes(id),
		}).map((row) => row.person.name);

	it("leaves out whom he only wants to meet", () => {
		expect(who("all").toSorted()).toEqual([
			...["Dan", "Friend", "Hi", "Never", "Theo"],
		]);
		expect(who("all", ["Never"])).not.toContain("Never");
	});

	it("filters by what it was, what he thinks and who it is", () => {
		expect(who("hi")).toEqual(["Hi"]);
		expect(who("sex")).toEqual(["Dan", "Theo"]);
		expect(who("again")).toEqual(["Theo"]);
		expect(who("friend")).toEqual(["Friend"]);
		expect(who("noProfile")).toEqual(["Dan"]);
	});
});
