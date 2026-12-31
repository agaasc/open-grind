import { describe, expect, it } from "vitest";

import { bothWant, planIn, whenIn } from "./chat-words";

/** A Wednesday, at six in the evening. */
const SENT = new Date(2026, 11, 16, 18).getTime();
const at = (day: number, hour = 0, minute = 0) =>
	new Date(2026, 11, day, hour, minute).getTime();

describe("when he says that they meet", () => {
	it.each([
		["tonight at 10", at(16, 22)],
		["Free tonight at 22:30?", at(16, 22, 30)],
		["come at 9", at(16, 21)],
		["Tomorrow around 8 works", at(17, 20)],
		["tomorrow morning at 10", at(17, 10)],
		["see you friday at 9pm", at(18, 21)],
		["απόψε στις 10;", at(16, 22)],
		["έλα αύριο στις 9", at(17, 21)],
		["ela apopse stis 11", at(16, 23)],
		["ikväll kl 20?", at(16, 20)],
		["tonight at 12", at(17)],
	])("knows the time in “%s”", (said, when) => {
		expect(whenIn(said, SENT)).toEqual({ at: when, time: "time" });
	});

	it("knows a day without a time, and the weekend", () => {
		expect(whenIn("I'm free tonight", SENT)).toEqual({
			...{ at: at(16), time: "day" },
		});
		expect(whenIn("Saturday?", SENT)).toEqual({ at: at(19), time: "day" });
		expect(whenIn("this weekend", SENT)).toEqual({
			...{ at: at(19), time: "weekend" },
		});
		expect(whenIn("το Σάββατο;", SENT)?.at).toBe(at(19));
	});

	it.each([
		"I can't tonight",
		"was there today",
		"δεν μπορώ απόψε",
		"I'm 35, 180 and 78",
		"at 5 km from you",
		"nice pics",
		"19cm",
	])("finds nothing in “%s”", (said) => {
		expect(whenIn(said, SENT)).toBeNull();
	});

	it("takes his last word, while that is still ahead", () => {
		const lines = [
			{ mine: true, text: "tomorrow at 5", at: SENT },
			{ mine: false, text: "ok", at: SENT },
			{ mine: false, text: "tonight at 10", at: SENT - 60_000 },
		];
		const within = 24 * 60 * 60_000;
		expect(planIn(lines, { now: SENT, within })).toMatchObject({
			...{ line: lines[2], when: { at: at(16, 22) } },
		});
		expect(planIn(lines, { now: at(16, 23), within })).toBeNull();
		expect(planIn(lines, { now: at(20), within })).toBeNull();
	});
});

describe("both want it", () => {
	const line = (mine: boolean, text: string, ago = 0) => ({
		...{ mine, text },
		at: SENT - ago,
	});
	const both = (...lines: ReturnType<typeof line>[]) =>
		bothWant(lines, { now: SENT, within: 1000 });

	it("needs a word of each, and not from long ago", () => {
		expect(both(line(true, "wanna meet?"), line(false, "I'm down"))).toBe(
			true,
		);
		expect(both(line(true, "να βρεθούμε;"), line(false, "ψήνομαι"))).toBe(
			true,
		);
		expect(both(line(true, "wanna meet?"), line(false, "maybe"))).toBe(
			false,
		);
		expect(
			both(line(true, "wanna meet?"), line(false, "not, come over")),
		).toBe(false);
		expect(
			both(line(true, "wanna meet?"), line(false, "I'm down", 5000)),
		).toBe(false);
	});
});
