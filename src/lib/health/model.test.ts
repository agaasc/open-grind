import { describe, expect, it } from "vitest";

import {
	defaultHealthSettings,
	type Health,
	healthSchema,
	healthSettings,
	listHealth,
	mergeHealth,
} from "./model";

const sex = (at: number) => ({
	item: { kind: "sex" as const, at, meet: null },
	at,
});

describe("the health list", () => {
	it("gives each kind with its id, without what was deleted", () => {
		const health: Health = {
			a: sex(1),
			b: { item: null, at: 5 },
			c: {
				item: { kind: "ownTest", name: "Mycoplasma", hidden: false },
				at: 2,
			},
		};
		expect(listHealth(health, "sex")).toEqual([
			{ kind: "sex", at: 1, meet: null, id: "a" },
		]);
		expect(listHealth(health, "ownTest")).toHaveLength(1);
	});

	it("takes the later word of two devices for each thing", () => {
		const merged = mergeHealth(
			{ a: sex(5), b: sex(1) },
			{ a: { item: null, at: 4 }, b: { item: null, at: 9 }, c: sex(2) },
		);
		expect(merged).toEqual({
			a: sex(5),
			b: { item: null, at: 9 },
			c: sex(2),
		});
	});

	it("keeps what only a newer version understands", () => {
		const newer = { x: { item: { kind: "allergy", to: "x" }, at: 3 } };
		const read = healthSchema.parse(newer);
		expect(read).toEqual(newer);
		expect(listHealth(read, "sex")).toEqual([]);
	});

	it("has settings before any were saved", () => {
		expect(healthSettings({})).toBe(defaultHealthSettings);
		expect(defaultHealthSettings.pepHint).toBe(false);
		expect(defaultHealthSettings.alertMinutes).toBe(30);
	});
});
