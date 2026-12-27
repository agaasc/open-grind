const PLACES = [
	["Berlin", "Berlin, Germany", 52.52, 13.4, 0.9],
	["Berlin", "Connecticut, United States", 41.62, -72.75, 0.4],
	["Berlingen", "Thurgau, Switzerland", 47.67, 9.02, 0.3],
	["Athens", "Athens, Greece", 37.98, 23.73, 0.9],
	["Stockholm", "Stockholm, Sweden", 59.33, 18.07, 0.9],
] as const;

export const demoPlaces = (placeName: string) =>
	PLACES.filter(([name]) =>
		name.toLowerCase().startsWith(placeName.trim().toLowerCase()),
	).map(([name, address, lat, lon, importance]) => ({
		...{ name, address, lat, lon, importance },
	}));
