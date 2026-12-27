import { invoke } from "@tauri-apps/api/core";

import { type Cities, citiesSchema } from "./model";

const NONE = "{}";

/** Where people live is only ever written encrypted. */
export class SealedCities {
	#held = NONE;
	#unread = false;

	async read(stored: Cities): Promise<Cities> {
		if (__DEMO__) return stored;
		try {
			const sealed = await invoke<string | null>("cities_load");
			const cities = citiesSchema.parse(JSON.parse(sealed ?? NONE));
			this.#held = JSON.stringify(cities);
			return cities;
		} catch (error) {
			console.error("Could not open the cities", error);
			this.#unread = true;
			return {};
		}
	}

	/** Answers what the settings file may hold, which is nothing. */
	async write(cities: Cities): Promise<Cities> {
		if (__DEMO__) return cities;
		const text = JSON.stringify(cities);
		if (text !== this.#held) {
			// Writing now would replace cities that are only out of reach.
			if (this.#unread) throw new Error("The cities could not be opened");
			await invoke("cities_save", { content: text });
			this.#held = text;
		}
		return {};
	}
}
