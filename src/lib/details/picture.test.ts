import { describe, expect, it, vi } from "vitest";

vi.mock("./details.svelte", () => ({ givenTo: () => ({}) }));

import { mergeDetails } from "./model";
import { cropSquare, settled } from "./picture";

const portrait = { width: 600, height: 1000 };

describe("the crop of a picture", () => {
	it("starts with the whole width in the middle", () => {
		expect(cropSquare(portrait, { x: 0.5, y: 0.5, zoom: 1 })).toEqual({
			...{ left: 0, top: 200, side: 600 },
		});
	});

	it("never leaves the picture, however far it is moved or zoomed", () => {
		for (const x of [-3, 0, 0.4, 1, 9])
			for (const y of [-3, 0, 0.4, 1, 9])
				for (const zoom of [0.1, 1, 2.5, 99]) {
					const { left, top, side } = cropSquare(portrait, {
						...{ x, y, zoom },
					});
					expect(side).toBeGreaterThanOrEqual(120);
					expect(left).toBeGreaterThanOrEqual(0);
					expect(top).toBeGreaterThanOrEqual(0);
					expect(left + side).toBeLessThanOrEqual(600.001);
					expect(top + side).toBeLessThanOrEqual(1000.001);
				}
	});

	it("moves on from where it stopped at an edge", () => {
		const far = settled(portrait, { x: 9, y: 0.5, zoom: 2 });
		expect(far).toEqual({ x: 0.75, y: 0.5, zoom: 2 });
		expect(settled(portrait, far)).toEqual(far);
	});
});

it("travels to the other device, and is taken back there", () => {
	const crop = { x: 0.5, y: 0.5, zoom: 1 };
	const picture = { full: "a", face: "b", crop };
	const known = { declined: [], name: null, photo: null };
	const phone = {
		"7": { ...known, given: { picture }, at: { picture: 5 } },
	};
	const tablet = { "7": { ...known, given: { age: 30 }, at: { age: 3 } } };
	const both = mergeDetails(tablet, phone);
	expect(both["7"]?.given).toEqual({ age: 30, picture });
	const gone = { "7": { ...known, given: {}, at: { picture: 6 } } };
	expect(mergeDetails(both, gone)["7"]?.given).toEqual({ age: 30 });
});
