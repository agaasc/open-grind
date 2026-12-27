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

it("shows a hidden distance only among people who are near", () => {
	const ids = (profiles: GridProfile[]) => [
		...withinDistance({ profiles, limit: { metres: 5000, hidden: true } }),
	];
	expect(
		ids([
			...[near(1, 100), near(2, 200), near(3, null), near(4, 5100)],
			...[near(5, 5200), near(6, null), near(7, 5300), near(8, null)],
		]),
	).toEqual([1, 2, 3]);
	// Someone boosted from far away changes nothing for those around him.
	expect(
		ids([
			...[near(1, 100), near(2, 9000), near(3, null)],
			...[near(4, 300), near(5, 400)],
		]),
	).toEqual([1, 3, 4, 5]);
	expect(ids([near(1, null)])).toEqual([1]);
});
