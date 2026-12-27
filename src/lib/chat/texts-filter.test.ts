import { expect, it } from "vitest";

import { passesTextsFilter, textsChoices } from "./texts-filter";

const passing = (texted: boolean, replied: boolean | null) =>
	textsChoices.filter((choice) =>
		passesTextsFilter({ choice, texted, replied }),
	);

it("tells apart who was texted, who answered and who did not", () => {
	expect(passing(false, null)).toEqual(["notTexted"]);
	expect(passing(true, true)).toEqual(["texted", "replied"]);
	expect(passing(true, false)).toEqual(["texted", "noReply"]);
	// He wrote and we never did.
	expect(passing(true, null)).toEqual(["texted"]);
});

it("lets everyone through while nothing is chosen", () => {
	expect(
		passesTextsFilter({ choice: null, texted: false, replied: null }),
	).toBe(true);
});
