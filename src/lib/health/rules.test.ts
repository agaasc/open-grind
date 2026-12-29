import { describe, expect, it } from "vitest";

import {
	DAY,
	doxyClock,
	doxyReminders,
	finalTest,
	HOUR,
	nextTest,
	onDemandRest,
	onDemandStart,
	tellSince,
} from "./rules";

const at = (text: string) => new Date(text).getTime();
const night = at("2026-12-28T23:00");

describe("the doxy clock", () => {
	it("counts 72 hours from the first sex that no dose covers", () => {
		const now = night + 23 * HOUR;
		expect(
			doxyClock({ sex: [night + 2 * HOUR, night], doses: [], now }),
		).toEqual({ since: night, until: night + 72 * HOUR, notBefore: null });
	});

	it("is quiet when a dose came after, or when it is not needed", () => {
		const now = night + 10 * HOUR;
		const sex = [night, night + HOUR];
		expect(doxyClock({ sex, doses: [night + 3 * HOUR], now })).toBeNull();
		expect(
			doxyClock({ sex, doses: [], dismissed: night + 2 * HOUR, now }),
		).toBeNull();
	});

	it("is over after 72 hours", () => {
		expect(
			doxyClock({ sex: [night], doses: [], now: night + 72 * HOUR }),
		).toBeNull();
	});

	it("does not start for a meet that is still to come", () => {
		expect(
			doxyClock({ sex: [night], doses: [], now: night - HOUR }),
		).toBeNull();
	});

	it("never asks for a second dose within a day", () => {
		const dose = night - 2 * HOUR;
		const clock = doxyClock({
			sex: [night],
			doses: [dose],
			now: night + HOUR,
		})!;
		expect(clock.notBefore).toBe(dose + DAY);
		for (const time of doxyReminders(clock))
			expect(time).toBeGreaterThanOrEqual(dose + DAY);
	});

	it("reminds after 2 hours, in the morning and 6 hours before the end", () => {
		const clock = doxyClock({ sex: [night], doses: [], now: night })!;
		expect(doxyReminders(clock)).toEqual([
			night + 2 * HOUR,
			at("2026-12-29T09:00"),
			night + 66 * HOUR,
		]);
	});

	it("means the same morning after sex in the middle of the night", () => {
		const late = at("2026-12-29T03:00");
		const clock = doxyClock({ sex: [late], doses: [], now: late })!;
		expect(doxyReminders(clock)).toContain(at("2026-12-29T09:00"));
	});
});

describe("PrEP on demand", () => {
	const sex = at("2027-01-02T22:00");

	it("wants 2 pills between 24 and 2 hours before", () => {
		expect(onDemandStart(sex)).toEqual({
			pills: 2,
			from: at("2027-01-01T22:00"),
			to: at("2027-01-02T20:00"),
		});
	});

	it("then 1 at 24 and 1 at 48 hours after the first two", () => {
		const started = at("2027-01-02T14:00");
		expect(
			onDemandRest({ started, sex: [sex] }).map(({ from }) => from),
		).toEqual([started + DAY, started + 2 * DAY]);
	});

	it("goes on with 1 a day when there is more sex", () => {
		const started = at("2027-01-02T14:00");
		const again = at("2027-01-04T22:00");
		const last = onDemandRest({ started, sex: [sex, again] }).at(-1)!.from;
		expect(last).toBeGreaterThanOrEqual(again + 2 * DAY - 24 * HOUR);
		expect(last).toBe(started + 4 * DAY);
	});
});

describe("tests and telling others", () => {
	const test = at("2026-12-22T12:00");

	it("goes back 60 days for gonorrhea and chlamydia", () => {
		expect(tellSince({ infection: "gonorrhea", at: test })).toBe(
			test - 60 * DAY,
		);
	});

	it("goes by the stage for syphilis, with the days of symptoms", () => {
		expect(
			tellSince({
				infection: "syphilis",
				at: test,
				stage: "primary",
				symptomDays: 5,
			}),
		).toBe(at("2026-09-22T12:00") - 5 * DAY);
		expect(tellSince({ infection: "syphilis", at: test })).toBeNull();
	});

	it("leaves HIV and hepatitis to the doctor", () => {
		expect(tellSince({ infection: "hiv", at: test })).toBeNull();
		expect(tellSince({ infection: "hepatitisC", at: test })).toBeNull();
	});

	it("knows the day of the last test", () => {
		const sex = at("2026-12-18T12:00");
		expect(finalTest({ infection: "syphilis", sex })).toBe(
			at("2027-03-12T12:00"),
		);
	});

	it("keeps the end of a month within the month", () => {
		expect(nextTest({ last: at("2026-11-30T12:00"), months: 3 })).toBe(
			at("2027-02-28T12:00"),
		);
	});
});
