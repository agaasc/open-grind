import { describe, expect, it } from "vitest";

import {
	type Meeting,
	meetingSchema,
	type Plan,
	planSchema,
} from "#lib/private-history/model.ts";
import type { Prep } from "./model";
import { changesFromMeets } from "./from-meets";
import { DAY, HOUR } from "./rules";

const now = new Date("2026-12-29T12:00").getTime();
const stamps = { createdAt: 0, updatedAt: 0 };
const meeting = (change: Partial<Meeting>) =>
	meetingSchema.parse({
		...{ kind: "meeting", id: "m", at: now - HOUR, people: [] },
		...{ protection: "none", ...stamps, ...change },
	});
const plan = (change: Partial<Plan>) =>
	planSchema.parse({
		...{ kind: "plan", id: "p", at: now + DAY, time: "time" },
		...{ people: [], agreed: ["Bareback"], ...stamps, ...change },
	});
const none = {
	...{ meetings: [], plans: [], sex: [], planned: [], prep: null, now },
};

describe("what Health learns from the meets", () => {
	it("knows of bareback, once, and nobody's name", () => {
		const changes = changesFromMeets({ ...none, meetings: [meeting({})] });
		expect(changes).toEqual([
			{
				id: "sex-of:m",
				item: { kind: "sex", at: now - HOUR, meet: "m" },
			},
		]);
		const sex = [
			{
				...{ kind: "sex" as const, at: now - HOUR, meet: "m" },
				id: "sex-of:m",
			},
		];
		expect(
			changesFromMeets({ ...none, meetings: [meeting({})], sex }),
		).toEqual([]);
		expect(changesFromMeets({ ...none, sex })).toEqual([
			{ id: "sex-of:m", item: null },
		]);
	});

	it("leaves out condoms, dates and old ones", () => {
		const meetings = [
			meeting({ protection: "condom" }),
			meeting({ what: ["date"], protection: null }),
			meeting({ at: now - 6 * DAY }),
		];
		expect(changesFromMeets({ ...none, meetings })).toEqual([]);
	});

	it("does not count the start of several days with someone as sex", () => {
		const plans = [plan({ until: now + 4 * DAY })];
		expect(changesFromMeets({ ...none, plans, prep: "pill" })).toEqual([
			{
				id: "p",
				item: {
					...{ kind: "planned", at: now + DAY, bareback: false },
					...{ prep: "pill", helper: null },
				},
			},
		]);
	});

	it("gets him ready for a plan in which he wants that", () => {
		const plans = [plan({ assist: true })];
		const made = changesFromMeets({ ...none, plans, prep: null });
		const ready = made.find(({ id }) => id === "prep-of:p");
		expect(ready?.item).toMatchObject({
			...{ kind: "prep", at: now + DAY, plan: "p", later: 0 },
		});
		const preps = [{ ...(ready!.item as Prep), id: "prep-of:p" }];
		const ids = (with_: ReturnType<typeof plan>[]) =>
			changesFromMeets({ ...none, plans: with_, preps, prep: null })
				.filter(({ id }) => id === "prep-of:p")
				.map(({ item }) => item);
		expect(ids(plans)).toEqual([]);
		expect(ids([plan({ assist: false })])).toEqual([null]);
		expect(ids([])).toEqual([null]);
		expect(ids([plan({ assist: true, at: now + 2 * DAY })])).toMatchObject([
			{ at: now + 2 * DAY },
		]);
	});

	it("does not touch what he noted by hand", () => {
		const sex = [
			{ kind: "sex" as const, at: now - HOUR, meet: null, id: "own" },
		];
		expect(changesFromMeets({ ...none, sex })).toEqual([]);
	});

	it("offers PrEP on demand for a bareback plan, and keeps his choice", () => {
		const item = {
			...{ kind: "planned" as const, at: now + DAY, bareback: true },
			...{ prep: "od", helper: null },
		};
		expect(
			changesFromMeets({ ...none, plans: [plan({})], prep: "od" }),
		).toEqual([{ id: "p", item }]);
		const planned = [{ ...item, prep: null, helper: "blue", id: "p" }];
		const later = plan({ at: now + 2 * DAY });
		expect(
			changesFromMeets({
				...{ ...none, plans: [later], prep: "od", planned },
			}),
		).toEqual([
			{
				id: "p",
				item: {
					...{ ...item, at: now + 2 * DAY },
					...{ prep: null, helper: "blue" },
				},
			},
		]);
	});

	it("forgets one that was cancelled or logged", () => {
		const planned = [
			{
				...{ kind: "planned" as const, at: now + DAY, id: "p" },
				...{ bareback: true, prep: null, helper: null },
			},
		];
		expect(
			changesFromMeets({
				...none,
				plans: [plan({ outcome: "iCancelled" })],
				planned,
			}),
		).toEqual([{ id: "p", item: null }]);
	});
});
