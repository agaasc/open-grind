import { describe, expect, it } from "vitest";

import {
	nameInChat,
	nameInProfile,
	namesInNote,
	otherWords,
} from "./find-name";

const best = (note: string) => namesInNote(note)[0] ?? null;

describe("a name in a note", () => {
	it.each([
		["Theo, architect, met at the gym with Marco", "Theo"],
		["nikos from Kypseli, call after 6", "Nikos"],
		["tall, his name is Erik", "Erik"],
		["Name: Qasim, tall", "Qasim"],
		["Νίκος, Κυψέλη", "Νίκος"],
		["τον λένε Γιώργο, ψηλός", "Γιώργος"],
		["Leo 34 yo Södermalm", "Leo"],
		["heter Björn", "Björn"],
	])("finds the one in “%s”", (note, name) => {
		expect(best(note)).toEqual({ name, sure: true });
	});

	it.each([
		["Alex and Sam, May"],
		["will come back in June"],
		["Will call him on Friday"],
		["with Nikos at the beach"],
		["Kjartanur, tall"],
	])("is not sure about “%s”", (note) => {
		expect(best(note)?.sure ?? false).toBe(false);
	});

	it.each([
		["from Paris, nice guy at the bar"],
		["rose tattoo on the arm"],
		["great kisser, lives near St George"],
		[""],
	])("finds none in “%s”", (note) => {
		expect(best(note)?.sure ?? false).toBe(false);
	});

	it("offers the other one and the rest of the words", () => {
		const note = "Theo, architect, met at the gym with Marco";
		const names = namesInNote(note);
		expect(names.map(({ name }) => name)).toEqual(["Theo", "Marco"]);
		expect(otherWords(note, names)).toEqual(["architect", "gym"]);
	});
});

describe("a name in a chat", () => {
	const chat = (...lines: string[]) =>
		nameInChat(
			lines.map((line, at) => ({
				at,
				mine: line.startsWith(">"),
				text: line.replace(/^>\s*/, ""),
			})),
		);

	it.each([
		[["Hey, I'm Theo"], "Theo"],
		[["im nikos btw"], "Nikos"],
		[["με λένε Γιώργο"], "Γιώργος"],
		[["My name is Qasim"], "Qasim"],
		[["> what's your name?", "erik", "you?"], "Erik"],
		[["> I'm Alex, and what is your name", "nice, Marco here"], "Marco"],
	])("finds it in %j", (lines, name) => {
		expect(chat(...lines)).toBe(name);
	});

	it.each([
		[["> I'm Theo"]],
		[["Hey Theo"]],
		[["I'm frank with you"]],
		[["I'm Greek"]],
		[["Marco?"]],
		[["my name is on the door"]],
	])("finds none in %j", (lines) => {
		expect(chat(...lines)).toBeNull();
	});
});

describe("a name on a profile", () => {
	const found = (displayName: string | null, about: string | null) =>
		nameInProfile({ displayName, about });
	it.each([
		["Nikos 28", null, "Nikos"],
		["nikos_34 ⬇️", null, "Nikos"],
		["ErikSthlm", null, "Erik"],
		["Γιώργος Κυψέλη", null, "Γιώργος"],
		["Marco", null, "Marco"],
		["Discreet top", "Hi, my name is Qasim, new here", "Qasim"],
		["", "I'm Theo. Ask me anything", "Theo"],
	])("finds it in “%s” and “%s”", (displayName, about, name) => {
		expect(found(displayName, about)).toEqual({ name, sure: true });
	});

	it.each([
		...["Hiroshi", "Wei 28", "Raj", "Oluwaseun", "Kwame 31", "Jędrzej"],
		...["Dmitriy", "Дмитрий 30", "محمد", "Søren", "Łukasz 33", "Minh 25"],
		...["Ji-hoon", "Emeka", "Çağlar", "Itay 29", "Juhani", "Gheorghe"],
		...["Somchai", "Aigars", "Dimitar", "Thabo", "Aarav", "Eirik", "Xabi"],
		...["Siobhan", "Nurlan", "Levan", "Bayu", "Ognjen", "Ciarán", "יוסי"],
	])("knows %s from anywhere in the world", (displayName) => {
		expect(found(displayName, null)?.sure).toBe(true);
	});

	it("finds a small one, and only guesses one it never heard of", () => {
		expect(found("hiroshi 28", null)).toEqual({
			...{ name: "Hiroshi", sure: true },
		});
		expect(found("Zqorvan 40", null)).toEqual({
			...{ name: "Zqorvan", sure: false },
		});
	});

	it.each([
		["Discreet top", "I'm new here"],
		["Masc 30", null],
		["Top", null],
		["Horny now", null],
		["From Paris", "looking for someone like Alex"],
		["Athens 35", null],
		["Μόνο τώρα", null],
		["mono tora", null],
		["Kile i Stockholm", null],
		[null, null],
	])("is sure of none in “%s” and “%s”", (displayName, about) => {
		expect(found(displayName, about)?.sure ?? false).toBe(false);
	});
});
