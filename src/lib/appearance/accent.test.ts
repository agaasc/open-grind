import { describe, expect, it } from "vitest";

import {
	accentPresets,
	accentVariables,
	luminance,
	ORIGINAL_ACCENT,
	textOn,
	toHex,
	toHsl,
	visibleAccent,
} from "./accent";

const contrast = (one: string, other: string) => {
	const [dark = 0, light = 0] = [luminance(one), luminance(other)].sort(
		(a, b) => a - b,
	);
	return (light + 0.05) / (dark + 0.05);
};

describe("accent colour", () => {
	it("turns the sliders into a colour and back", () => {
		expect(toHex(ORIGINAL_ACCENT)).toBe("#ffcc00");
		expect(toHsl("#ffcc00")).toEqual(ORIGINAL_ACCENT);
		expect(toHsl("#808080").saturation).toBe(0);
	});

	it.each([
		"#000000",
		"#0000ff",
		"#3b0000",
		"#ffffff",
		...accentPresets.map(({ color }) => color),
	])("keeps %s visible, and the text on it readable", (color) => {
		const shown = visibleAccent(color);
		expect(contrast(shown, "#0a0a0a")).toBeGreaterThan(3);
		expect(contrast(shown, textOn(shown))).toBeGreaterThan(4);
		expect(
			contrast(
				accentVariables(color)["--message-bubble-out"] ?? "",
				"#000000",
			),
		).toBeGreaterThan(6.9);
	});

	it("leaves a colour that is bright enough as it is", () => {
		for (const { color } of accentPresets)
			expect(visibleAccent(color)).toBe(color);
	});

	it("tells sent messages from received ones when both would be blue", () => {
		expect(accentVariables("#4798f5")).toHaveProperty(
			"--message-bubble-in",
		);
		expect(accentVariables("#f368ae")).not.toHaveProperty(
			"--message-bubble-in",
		);
	});
});
