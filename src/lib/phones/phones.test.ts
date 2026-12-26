import { expect, it } from "vitest";

import { numbersFrom, numbersIn } from "./find";
import { mergePhones } from "./model";
import {
	cleanNumber,
	likelyCodes,
	sameNumber,
	showNumber,
	withCode,
} from "./number";

const read = (text: string) =>
	numbersIn(text).map(({ number, sure }) => `${number}${sure ? "" : "?"}`);

it.each([
	["Text me on 07700 900123", ["07700900123"]],
	["WhatsApp is better: +44 7700 900456", ["+447700900456"]],
	["0046 70-174 06 05", ["+46701740605"]],
	["+44 (0)7700 900 123", ["+447700900123"]],
	["wa.me/447700900123", ["+447700900123"]],
	["https://wa.me/447700900123?text=hi", ["+447700900123"]],
	["Κινητό 690 000 0001", ["6900000001"]],
	["6900000001", ["6900000001"]],
	["070 174 06 05 or 070-174 06 12", ["0701740605", "0701740612"]],
	["order number 0701740633", ["0701740633?"]],
	["4915112345678", ["4915112345678?"]],
])("finds what is a number in “%s”", (text, numbers) => {
	expect(read(text)).toEqual(numbers);
});

it.each([
	"I am free 26/12/2026 21:00",
	"2026-12-26 at 20:30",
	"37.98381, 23.72754",
	"185 cm 80 kg, 34",
	"https://example.com/p/0701740605",
	"192.168.100.101",
	"it cost 1.250.000",
])("does not take “%s” for one", (text) => {
	expect(read(text)).toEqual([]);
});

it("takes only his numbers, and the one with its code", () => {
	const say = (text: string, at: number, mine = false) => ({
		text,
		at,
		mine,
	});
	const found = numbersFrom([
		say("07700 900123", 3),
		say("my number is +447700900123", 2),
		say("call me 0701740605", 1, true),
	]);
	expect(found).toMatchObject([{ number: "+447700900123", at: 3 }]);
});

it("puts the code before a number the way it is dialled", () => {
	const add = (number: string, code: string) => withCode({ number, code });
	expect(add("0701740605", "46")).toBe("+46701740605");
	expect(add("6900000001", "30")).toBe("+306900000001");
	expect(add("0612345678", "39")).toBe("+390612345678");
	expect(add("306900000001", "30")).toBe("+306900000001");
	expect(add("+447700900123", "30")).toBe("+447700900123");
	expect(cleanNumber(" 0044 7700 900123 ")).toBe("+447700900123");
	expect(showNumber("+306900000001")).toBe("+30 690 000 0001");
	expect(showNumber("+35799000000")).toBe("+357 990 000 00");
	expect(sameNumber("07700900123", "+447700900123")).toBe(true);
	expect(sameNumber("+467700900123", "+447700900123")).toBe(false);
});

it("offers the codes he uses, then that of his phone", () => {
	const numbers = ["+46701740605", "+447700900123", "+46701740612", "0701"];
	expect(likelyCodes({ numbers, region: "GR" })).toEqual(["46", "44", "30"]);
	expect(likelyCodes({ numbers: [], region: null })).toEqual([]);
});

it("joins two devices person by person", () => {
	const one = (number: string | null, at: number) => ({
		...{ number, at, name: null, photo: null },
	});
	const ours = { "1": one("+1", 5), "2": one("+2", 1) };
	const theirs = { "1": one(null, 9), "2": one("+3", 0) };
	const merged = { "1": one(null, 9), "2": one("+2", 1) };
	expect(mergePhones(ours, theirs)).toEqual(merged);
	expect(mergePhones(theirs, ours)).toEqual(merged);
});
