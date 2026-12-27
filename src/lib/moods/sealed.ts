import { invoke } from "@tauri-apps/api/core";

import { type Moods, moodsSchema } from "./model";

const NONE = "{}";

/**
 * Moods hold texts about a person, so they are encrypted on the device and
 * never stay in the plain settings file with the rest.
 */
export class SealedMoods {
	/** What the encrypted file has, as far as known. */
	#held = NONE;
	#unread = false;
	/** The key could not be used, so the settings keep them for now. */
	#plain = false;

	/** `stored` is what an older version left in the settings file. */
	async read(stored: Moods): Promise<{ moods: Moods; moved: boolean }> {
		if (__DEMO__) return { moods: stored, moved: false };
		const text = JSON.stringify(stored);
		if (text !== NONE) {
			try {
				await invoke("moods_save", { content: text });
				this.#held = text;
				return { moods: stored, moved: true };
			} catch (error) {
				console.error("Could not encrypt the moods", error);
				this.#held = text;
				this.#plain = true;
				return { moods: stored, moved: false };
			}
		}
		try {
			const sealed = await invoke<string | null>("moods_load");
			const moods = moodsSchema.parse(JSON.parse(sealed ?? NONE));
			this.#held = JSON.stringify(moods);
			return { moods, moved: false };
		} catch (error) {
			console.error("Could not open the moods", error);
			this.#unread = true;
			return { moods: stored, moved: false };
		}
	}

	/** Encrypts them, and answers what the settings file may hold. */
	async write(moods: Moods): Promise<Moods> {
		if (__DEMO__) return moods;
		const text = JSON.stringify(moods);
		if (text !== this.#held) {
			// Writing now would replace moods that are only out of reach.
			if (this.#unread) throw new Error("The moods could not be opened");
			await invoke("moods_save", { content: text });
			this.#held = text;
			this.#plain = false;
		}
		return this.#plain ? moods : {};
	}
}
