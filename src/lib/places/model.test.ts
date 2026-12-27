import { expect, it } from "vitest";

import { encodeGeohash } from "#lib/model/geohash.ts";
import {
	areaOf,
	listPlaces,
	mergePlaces,
	movePlace,
	nextRank,
	placeAt,
	type Places,
} from "./model";

const athens = { lat: 37.98, lon: 23.73 };
const malmo = { lat: 55.6, lon: 13 };
const kept = (name: string, rank: number, spot = athens, at = 1) => ({
	place: { name, area: "", ...spot, rank },
	at,
});
const places: Places = {
	a: kept("Home", 0),
	b: kept("Flat", 1, malmo),
	c: { place: null, at: 1 },
	d: kept("Work", 2, { lat: 38.05, lon: 23.8 }),
};
const names = (of: Places) => listPlaces(of).map(({ name }) => name);

it("knows the place it is set to, but not while it follows the phone", () => {
	const at = { places, geohash: encodeGeohash(malmo) };
	expect(placeAt({ ...at, autoUpdateLocation: false })?.name).toBe("Flat");
	expect(placeAt({ ...at, autoUpdateLocation: true })).toBeNull();
	const elsewhere = encodeGeohash({ lat: 55.61, lon: 13 });
	expect(
		placeAt({ places, geohash: elsewhere, autoUpdateLocation: false }),
	).toBeNull();
});

it("moves one up without touching the others for nothing", () => {
	const moved = movePlace({ places, from: 1, to: 0, now: 9 });
	expect(names(moved)).toEqual(["Flat", "Home", "Work"]);
	expect(moved["d"]).toBe(places["d"]);
	expect(nextRank(moved)).toBe(3);
	expect(nextRank({})).toBe(0);
});

it("joins two devices place by place, deleted ones too", () => {
	const theirs: Places = {
		a: { place: null, at: 5 },
		b: kept("Old name", 1, malmo, 0),
		e: kept("Berlin", 3),
	};
	const merged = mergePlaces(places, theirs);
	expect(names(merged)).toEqual(["Flat", "Work", "Berlin"]);
	expect(names(mergePlaces(theirs, places))).toEqual(names(merged));
});

it("names the area only while the pin is still there", () => {
	const found = { name: "Malmö", address: "Malmö, Sweden", ...malmo };
	expect(areaOf({ found, pin: { lat: 55.605, lon: 13.01 } })).toBe(
		"Malmö, Sweden",
	);
	expect(areaOf({ found, pin: athens })).toBe("");
	expect(areaOf({ found: null, pin: malmo })).toBe("");
});
