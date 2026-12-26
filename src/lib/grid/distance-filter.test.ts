import { expect, it } from "vitest";

import type { GridProfile } from "./grid";
import { isPastDistance, withinDistance } from "./distance-filter";

const near = (id: number, distance: number | null) =>
	({ type: "rendered", id, distance }) as GridProfile;
const unloaded = (id: number) => ({ type: "lazy", id }) as GridProfile;

it("keeps who is near, and who is not loaded yet only among them", () => {
	const profiles = [
		...[near(1, 100), unloaded(2), near(3, null), near(4, 5000)],
		...[near(5, 5001), unloaded(6)],
	];
	const ids = (hidden: boolean) => [
		...withinDistance({ profiles, limit: { metres: 5000, hidden } }),
	];
	expect(ids(false)).toEqual([1, 2, 4]);
	expect(ids(true)).toEqual([1, 2, 3, 4]);
});

it("stops only once everyone new is too far", () => {
	const far = Array.from({ length: 10 }, (_, id) => near(id, 6000 + id));
	const past = (profiles: GridProfile[]) =>
		isPastDistance({ profiles, metres: 5000 });
	expect(past([near(99, 10), ...far])).toBe(true);
	expect(past([...far, near(99, 10)])).toBe(false);
	expect(past(far.slice(1))).toBe(false);
	expect(past([...far, near(99, null)])).toBe(true);
});
