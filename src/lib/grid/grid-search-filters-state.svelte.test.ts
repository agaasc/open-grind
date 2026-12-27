import { beforeEach, describe, expect, it, vi } from "vitest";

const { getPreferencesMock, setPreferencesMock, getTagsMock } = vi.hoisted(
	() => ({
		getPreferencesMock: vi.fn(),
		setPreferencesMock: vi.fn(() => Promise.resolve()),
		getTagsMock: vi.fn(),
	}),
);

const { arrived } = vi.hoisted(() => ({
	arrived: { filters: undefined as unknown },
}));

vi.mock("#lib/api/users/tags.ts", () => ({ getTags: getTagsMock }));

vi.mock("#lib/app-data/preferences.svelte.ts", () => ({
	getPreferences: getPreferencesMock,
	preferencesSnapshot: () => ({ gridSearchFilters: arrived.filters }),
	setPreferences: setPreferencesMock,
}));

import { filtersArrived } from "#lib/app-data/persisted-filters-state.svelte.ts";
import { GridSearchFiltersState } from "#lib/grid/grid-search-filters-state.svelte.ts";
import { defaultFilters } from "#lib/model/browse/grid/filters.ts";

const languages = [
	{
		language: "en",
		categoryCollection: [
			{
				text: "Interests",
				possessiveText: null,
				tags: [{ tagId: 1, key: "hiking", text: "Hiking" }],
			},
		],
	},
];

async function loadedState(onQueryChange = vi.fn()) {
	const state = new GridSearchFiltersState({ onQueryChange });
	await state.ready;
	return { state, onQueryChange };
}

beforeEach(() => {
	getPreferencesMock.mockReset();
	setPreferencesMock.mockClear();
	getTagsMock.mockReset();
	getTagsMock.mockResolvedValue(languages);
});

describe("resolveTagKeys", () => {
	const savedTags = (tags: string[], tagsEnabled = true) =>
		getPreferencesMock.mockResolvedValue({
			gridSearchFilters: { ...defaultFilters, tagsEnabled, tags },
		});

	it("replaces saved tag texts with their keys", async () => {
		savedTags(["Hiking", "unknown"]);
		const { state, onQueryChange } = await loadedState();

		await state.resolveTagKeys();

		expect(state.value?.tags).toEqual(["hiking", "unknown"]);
		expect(setPreferencesMock).toHaveBeenCalledExactlyOnceWith({
			gridSearchFilters: {
				...defaultFilters,
				tagsEnabled: true,
				tags: ["hiking", "unknown"],
			},
		});
		expect(onQueryChange).not.toHaveBeenCalled();
	});

	it("skips the tags request when the tags filter sends nothing", async () => {
		savedTags(["Hiking"], false);
		const { state } = await loadedState();

		await state.resolveTagKeys();

		expect(getTagsMock).not.toHaveBeenCalled();
		expect(state.value?.tags).toEqual(["Hiking"]);
	});

	it("replaces texts that arrive after an earlier run", async () => {
		savedTags(["hiking"]);
		const { state } = await loadedState();
		await state.resolveTagKeys();

		state.set({ tags: ["Hiking", "Hiking"] });
		await state.resolveTagKeys();

		expect(state.value?.tags).toEqual(["hiking"]);
	});

	it("keeps tags the user changed while the tag list was loading", async () => {
		savedTags(["Hiking"]);
		const { promise, resolve } = Promise.withResolvers<unknown[]>();
		getTagsMock.mockReturnValueOnce(promise);
		const { state } = await loadedState();

		const resolving = state.resolveTagKeys();
		state.set({ tags: ["gaming"] });
		resolve(languages);
		await resolving;

		expect(state.value?.tags).toEqual(["gaming"]);
		expect(setPreferencesMock).toHaveBeenCalledOnce();
	});

	it("gives up on a tag list that never loads", async () => {
		savedTags(["Hiking"]);
		getTagsMock.mockReturnValueOnce(new Promise(() => {}));
		vi.spyOn(console, "error").mockImplementation(() => {});
		vi.useFakeTimers();
		const { state } = await loadedState();

		const resolving = state.resolveTagKeys();
		await vi.advanceTimersByTimeAsync(5_000);
		await resolving;
		vi.useRealTimers();

		expect(state.value?.tags).toEqual(["Hiking"]);
	});

	it("tries again after the tags request fails", async () => {
		savedTags(["Hiking"]);
		getTagsMock.mockRejectedValueOnce(new Error("offline"));
		vi.spyOn(console, "error").mockImplementation(() => {});
		const { state } = await loadedState();

		await state.resolveTagKeys();
		expect(state.value?.tags).toEqual(["Hiking"]);

		await state.resolveTagKeys();
		expect(state.value?.tags).toEqual(["hiking"]);
	});
});

describe("filters of another device", () => {
	it("shows them at once, and asks for the grid again", async () => {
		getPreferencesMock.mockResolvedValue({});
		const { state, onQueryChange } = await loadedState();
		arrived.filters = { ...defaultFilters, ageEnabled: true };

		filtersArrived(["units"]);
		expect(onQueryChange).not.toHaveBeenCalled();
		filtersArrived(["gridSearchFilters"]);

		expect(state.value?.ageEnabled).toBe(true);
		expect(onQueryChange).toHaveBeenCalledOnce();
		expect(setPreferencesMock).not.toHaveBeenCalled();
		filtersArrived(["gridSearchFilters"]);
		expect(onQueryChange).toHaveBeenCalledOnce();
	});
});
