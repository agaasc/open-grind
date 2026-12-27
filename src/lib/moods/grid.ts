import { gridState } from "#lib/grid/grid-state.svelte.ts";
import { deepEqual } from "#lib/util/deep-equal.ts";
import type { MoodGrid } from "./model";

export function gridNow(): MoodGrid {
	const { positionEnabled, positions, ageEnabled, age } =
		gridState.filters.snapshot();
	return { positionEnabled, positions, ageEnabled, age };
}

export const showsInGrid = (grid: MoodGrid): boolean =>
	deepEqual(sorted(grid), sorted(gridNow()));

const sorted = (grid: MoodGrid) => ({
	positions: grid.positionEnabled ? grid.positions.toSorted() : [],
	age: grid.ageEnabled ? grid.age : null,
});

export function showInGrid(grid: MoodGrid): void {
	gridState.filters.set({ ...grid });
}
