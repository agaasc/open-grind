import { expect, it } from "vitest";

import { talkedLast } from "./talking";

const MINUTE = 60_000;
/** Such as "m0 h1 m2 h3", in minutes and oldest first. */
const chat = (text: string) =>
	text
		.split(" ")
		.map((one) => ({
			mine: one.startsWith("m"),
			at: Number(one.slice(1)) * MINUTE,
			reaction: false,
		}))
		.reverse();

it("is talking once both wrote twice within 15 minutes", () => {
	expect(talkedLast([])).toBeNull();
	expect(talkedLast(chat("m0 h1 m2"))).toBeNull();
	expect(talkedLast(chat("m0 h1 m2 h3"))).toBe(3 * MINUTE);
	expect(talkedLast(chat("m0 h1 m10 h15"))).toBe(15 * MINUTE);
	expect(talkedLast(chat("m0 h1 m10 h16"))).toBeNull();
	// The last time counts, and what came after it is not one.
	expect(talkedLast(chat("m0 h1 m2 h3 h500 h501 m900"))).toBe(3 * MINUTE);
});

it("does not take a reaction for a message", () => {
	const messages = chat("m0 h1 m2 h3");
	messages[0]!.reaction = true;
	expect(talkedLast(messages)).toBeNull();
});
