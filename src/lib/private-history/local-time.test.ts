import { expect, it } from "vitest";

import { fromLocalInput, toLocalInput } from "./local-time";

it("goes to the field and back without losing a minute", () => {
	const at = new Date(2026, 11, 5, 9, 7).getTime();
	expect(toLocalInput(at)).toBe("2026-12-05T09:07");
	expect(fromLocalInput("2026-12-05T09:07")).toBe(at);
	expect(fromLocalInput("2026-12-05T09:07:30")).toBe(at);
});

it("ignores an emptied field", () => {
	expect(fromLocalInput("")).toBeNull();
});
