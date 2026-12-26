import { expect, it } from "vitest";

import { chosenParts, settingsFor } from "./parts";

const stamped = (value: unknown) => ({ value, at: 1 });
const settings = {
	units: stamped("metric"),
	moods: stamped({}),
	phones: stamped({}),
	socials: stamped({}),
};
const keysWithout = (...leftOut: string[]) => {
	const held = settingsFor({ settings, chosen: chosenParts(leftOut) });
	return held === null ? null : Object.keys(held);
};

it("holds everything until something is left out", () => {
	expect(chosenParts([]).size).toBe(7);
	expect(chosenParts(["profiles"]).has("profiles")).toBe(false);
	expect(chosenParts(["chats"]).has("chatMedia")).toBe(false);
});

it("keeps the phone numbers and accounts apart from the settings", () => {
	expect(keysWithout()).toEqual(["units", "moods", "phones", "socials"]);
	expect(keysWithout("numbers")).toEqual(["units", "moods"]);
	expect(keysWithout("settings")).toEqual(["phones", "socials"]);
	expect(keysWithout("settings", "numbers")).toBeNull();
});
