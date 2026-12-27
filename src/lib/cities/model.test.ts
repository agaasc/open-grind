import { expect, it } from "vitest";

import {
	type Cities,
	mergeCities,
	NO_CITY,
	passesCityFilter,
	placeToCity,
	usedCities,
} from "./model";

const berlin = placeToCity({
	...{ name: "Berlin", address: "Berlin, Germany", lat: 52.5, lon: 13.4 },
});
const other = placeToCity({
	...{ name: "Berlin", address: "Connecticut, United States" },
	...{ lat: 41.6, lon: -72.7 },
});
const given = (city: typeof berlin | null, at = 1) => ({
	...{ city, at, name: "Theo", photo: null },
});

it("keeps two cities of the same name apart", () => {
	expect(berlin.region).toBe("Germany");
	const cities: Cities = {
		...{ "1": given(berlin), "2": given(other), "3": given(berlin) },
		"4": given(null),
	};
	expect(usedCities(cities).map(({ people }) => people)).toEqual([
		[2],
		[1, 3],
	]);
	const passing = (choice: string | null) =>
		[1, 2, 3, 4, 5].filter((profileId) =>
			passesCityFilter({ choice, cities, profileId }),
		);
	expect(passing(null)).toHaveLength(5);
	expect(passing("Berlin|Germany")).toEqual([1, 3]);
	expect(passing(NO_CITY)).toEqual([4, 5]);
});

it("joins two devices person by person, removals too", () => {
	const ours = { "1": given(berlin, 5), "2": given(berlin, 5) };
	const theirs = {
		"1": given(null, 9),
		"2": given(other, 1),
		"3": given(other),
	};
	const merged = {
		...{ "1": given(null, 9), "2": given(berlin, 5), "3": given(other) },
	};
	expect(mergeCities(ours, theirs)).toEqual(merged);
	expect(mergeCities(theirs, ours)).toEqual(merged);
});
