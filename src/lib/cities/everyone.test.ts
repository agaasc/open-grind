import { expect, it } from "vitest";

import type { GridProfile } from "#lib/grid/grid.ts";
import { nearestCities, peopleForCity } from "./everyone";
import type { Cities } from "./model";

const athens = { name: "Athens", region: "Greece", lat: 37.98, lon: 23.73 };
const berlin = { name: "Berlin", region: "Germany", lat: 52.52, lon: 13.4 };
const given = (city: typeof athens | null) => ({
	...{ city, at: 1, name: null, photo: null },
});
const cities: Cities = { 1: given(athens), 2: given(berlin), 3: given(null) };

const seen = (id: number, distance: number | null) =>
	({
		...{ type: "rendered", id, distance, displayName: `P${id}` },
		profilePhotosHashes: ["a", "b"],
	}) as GridProfile;

it("takes only those within ten kilometres who have no city", () => {
	const lazy = { type: "lazy", id: 9 } as GridProfile;
	const profiles = [
		...[seen(1, 10), seen(3, 9_000), seen(4, 10_000)],
		...[seen(5, 10_001), seen(6, null), lazy],
	];
	const { people, ...left } = peopleForCity({ profiles, cities });
	expect(people.map(({ profileId }) => profileId)).toEqual([3, 4]);
	expect(people[0]).toEqual({ profileId: 3, name: "P3", photo: "a" });
	expect(left).toEqual({ having: 1, further: 1, unknown: 2 });
});

it("puts the nearest city first", () => {
	const near = nearestCities({ cities, from: { lat: 38, lon: 23.7 } });
	expect(near.map(({ city }) => city.name)).toEqual(["Athens", "Berlin"]);
	expect(near[0]?.metres).toBeLessThan(5_000);
});
