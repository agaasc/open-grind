import { describe, expect, it } from "vitest";

import type { DueDose } from "./doses";
import { defaultHealthSettings, type Medicine, type WithId } from "./model";
import { MOST_NOTICES, waitingFor } from "./notices";
import { DAY, HOUR } from "./rules";

const MINUTE = 60_000;
const now = new Date("2026-12-29T12:00").getTime();
const ten = new Date("2026-12-29T22:00").getTime();
const medicine = (id: string, use: Medicine["use"]): WithId<Medicine> => ({
	...{ id, kind: "medicine", use, name: id, times: [22 * 60], pills: 1 },
	...{ left: null, leftAt: 0, warnDays: 7, alert: true },
	...{ boosted: false, paused: false, since: 0 },
});
const prep = medicine("prep", "prepDaily");
const dose = (at: number): DueDose => ({
	...{ id: `prep@${at}`, medicine: prep, due: at, at, pills: 1 },
	...{ state: "open", takenAt: null },
});
const nothing = {
	...{ daily: [], doxy: null, onDemand: null, meets: [], nextTest: null },
	...{ vaccines: [], low: [], settings: defaultHealthSettings },
	...{ alarms: false, now },
};

describe("what waits in iOS", () => {
	it("comes again every 5 minutes and is loud after 30", () => {
		const [one] = waitingFor({ ...nothing, daily: [dose(ten)] });
		expect(one!.times.map((time) => (time - ten) / MINUTE)).toEqual([
			0, 5, 10, 15, 20, 25, 30,
		]);
		expect(one).toMatchObject({ loudLast: true, alarmAt: null });
	});

	it("rings in place of the last one where iOS allows it", () => {
		const [one] = waitingFor({
			...{ ...nothing, daily: [dose(ten)], alarms: true },
		});
		expect(one!.times).toHaveLength(6);
		expect(one).toMatchObject({
			alarmAt: ten + 30 * MINUTE,
			loudLast: false,
		});
	});

	it("is never loud when he turned that off", () => {
		const settings = { ...defaultHealthSettings, alert: false };
		const [one] = waitingFor({
			...{ ...nothing, daily: [dose(ten)], alarms: true, settings },
		});
		expect(one).toMatchObject({ alarmAt: null, loudLast: false });
		expect(one!.times).toHaveLength(8);
	});

	it("reaches over days and stays within what iOS keeps", () => {
		const daily = Array.from({ length: 30 }, (_, day) =>
			dose(ten + day * DAY),
		);
		const all = waitingFor({ ...nothing, daily });
		const count = all.reduce((sum, { times }) => sum + times.length, 0);
		expect(count).toBe(MOST_NOTICES);
		expect(all.length).toBeGreaterThan(9);
		expect(all[0]!.times).toHaveLength(7);
	});

	it("goes on in the middle of one", () => {
		const [one] = waitingFor({
			...{ ...nothing, daily: [dose(ten)], now: ten + 12 * MINUTE },
		});
		expect(one!.times[0]).toBe(ten + 15 * MINUTE);
	});

	it("reminds of doxy, loud the last time", () => {
		const clock = {
			...{ since: now - HOUR, until: now + 71 * HOUR, notBefore: null },
		};
		const [one] = waitingFor({
			...nothing,
			doxy: { medicine: medicine("doxy", "doxy"), clock },
		});
		expect(one).toMatchObject({ loudLast: true, canMove: false });
		expect(one!.times.at(-1)).toBe(clock.until - 6 * HOUR);
	});

	it("wants 2 pills before a meet, the last time before it is too late", () => {
		const at = now + 30 * HOUR;
		const [one] = waitingFor({
			...nothing,
			meets: [
				{
					...{ id: "plan", at, helper: null },
					prep: medicine("od", "prepOnDemand"),
				},
			],
		});
		expect(one).toMatchObject({ group: "before:plan", pills: 2 });
		expect(one!.times[0]).toBe(at - 24 * HOUR);
		expect(one!.times.at(-1)).toBeLessThan(at - 2 * HOUR);
	});

	it("then one a day, without those he took", () => {
		const od = medicine("od", "prepOnDemand");
		const started = now - HOUR;
		const all = waitingFor({
			...nothing,
			onDemand: {
				...{ medicine: od, started, sex: [now] },
				done: new Set([`od@${started + DAY}`]),
			},
		});
		expect(all.map(({ group }) => group)).toEqual([
			`od@${started + 2 * DAY}`,
		]);
	});

	it("says a week before that a test is due, and on the day", () => {
		const nextTest = now + 20 * DAY;
		const [one] = waitingFor({ ...nothing, nextTest });
		expect(one!.kind).toBe("test");
		expect(one!.times).toHaveLength(2);
		expect(new Date(one!.times[0]!).getHours()).toBe(10);
	});
});
