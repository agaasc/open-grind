import type { Meeting } from "#lib/private-history/model.ts";
import { addDays } from "./doses";
import { type TestDay, testNames, type WithId } from "./model";
import { DAY, type Infection, tellSince } from "./rules";

export const isInfection = (test: string): test is Infection =>
	test !== "kidneys" && (testNames as readonly string[]).includes(test);

/** Found on that day, each once. */
export const foundOn = ({ results }: TestDay): Infection[] => [
	...new Set(
		results
			.filter(({ result }) => result === "positive")
			.map(({ test }) => test)
			.filter(isInfection),
	),
];

/** Since when sex counts for each. Null where a doctor has to say it. */
export const sinceFor = (
	{ day, stage, symptomDays }: TestDay,
	infection: Infection,
): number | null =>
	tellSince({
		...{ infection, at: day, symptomDays },
		stage: stage ?? undefined,
	});

export type Contact = {
	/** A person, or a meet where he could not name someone. */
	id: string;
	person: string | null;
	/** The last time. */
	at: number;
	bareback: boolean;
	infections: Infection[];
	informed: boolean;
};

/** Sex after the test and before the treatment worked counts too. */
const AFTER_TEST = 14 * DAY;

export function contactsOf({
	test,
	meetings,
}: {
	test: TestDay;
	meetings: readonly Meeting[];
}): Contact[] {
	const until = test.waitUntil ?? test.day + AFTER_TEST;
	const found = new Map<string, Contact>();
	const sinces = foundOn(test).flatMap((infection) => {
		const since = sinceFor(test, infection);
		return since === null ? [] : [{ infection, since }];
	});
	for (const meeting of meetings) {
		if (!meeting.what.includes("sex") || meeting.at > until) continue;
		const its = sinces
			.filter(({ since }) => meeting.at >= since)
			.map(({ infection }) => infection);
		if (its.length === 0) continue;
		const who = [
			...meeting.people.map((person) => ({ id: person, person })),
			...(meeting.unknownPeople > 0 || meeting.people.length === 0
				? [{ id: `meet:${meeting.id}`, person: null }]
				: []),
		];
		for (const { id, person } of who) {
			const known = found.get(id);
			found.set(id, {
				...{ id, person },
				at: Math.max(known?.at ?? 0, meeting.at),
				bareback:
					(known?.bareback ?? false) || meeting.protection === "none",
				infections: [
					...new Set([...(known?.infections ?? []), ...its]),
				],
				informed: test.informed.includes(id),
			});
		}
	}
	return [...found.values()].sort((a, b) => b.at - a.at);
}

/** How long someone who knows keeps his mark. */
const SHOWN = 90;

export type HealthMark = {
	kind: "inform" | "informed";
	test: string;
	contact: Contact;
};

/** The most urgent one for each person. */
export function marksOf({
	tests,
	meetings,
	now,
}: {
	tests: readonly WithId<TestDay>[];
	meetings: readonly Meeting[];
	now: number;
}): Map<string, HealthMark> {
	const marks = new Map<string, HealthMark>();
	for (const test of tests) {
		if (addDays(test.day, SHOWN) < now) continue;
		for (const contact of contactsOf({ test, meetings })) {
			if (contact.person === null) continue;
			if (marks.get(contact.person)?.kind === "inform") continue;
			marks.set(contact.person, {
				...{ kind: contact.informed ? "informed" : "inform" },
				...{ test: test.id, contact },
			});
		}
	}
	return marks;
}

/** What counts now for each test, with the day it is from. */
export function lastResults(tests: readonly TestDay[]): {
	test: string;
	result: "waiting" | "negative" | "positive";
	load: string;
	day: number;
}[] {
	const found = new Map<string, ReturnType<typeof lastResults>[number]>();
	for (const { day, results } of [...tests].sort((a, b) => b.day - a.day))
		for (const { test, result, load } of results) {
			const known = found.get(test);
			if (known !== undefined && known.day !== day) continue;
			// Throat and ass of one day are one result: the worst of them.
			const order = ["negative", "waiting", "positive"];
			if (
				known === undefined ||
				order.indexOf(result) > order.indexOf(known.result)
			)
				found.set(test, { ...{ test, result, load, day } });
		}
	return [...found.values()];
}
