import { invoke } from "@tauri-apps/api/core";
import type z from "zod";

const NONE = "{}";

type SealedName =
	| "cities"
	| "details"
	| "filters"
	| "health"
	| "phones"
	| "phrases"
	| "places"
	| "socials"
	| "together";

/** Private lists that belong to the settings but are only written encrypted. */
export class SealedRecord<T extends Record<string, unknown>> {
	readonly #name: SealedName;
	readonly #schema: z.ZodType<T>;
	#held: string;
	/** What `held` was made of. */
	#last: T | null = null;
	#unread = false;

	constructor({ name, schema }: { name: SealedName; schema: z.ZodType<T> }) {
		this.#name = name;
		this.#schema = schema;
		this.#held = JSON.stringify(schema.parse({}));
	}

	async read(stored: T): Promise<T> {
		if (__DEMO__) return stored;
		try {
			const sealed = await invoke<string | null>(`${this.#name}_load`);
			const record = this.#schema.parse(JSON.parse(sealed ?? NONE));
			this.#held = JSON.stringify(record);
			this.#last = record;
			return record;
		} catch (error) {
			console.error(`Could not open the ${this.#name}`, error);
			this.#unread = true;
			return this.#schema.parse({});
		}
	}

	/** Answers what the settings file may hold, which is nothing. */
	async write(record: T): Promise<T> {
		if (__DEMO__) return record;
		if (record === this.#last) return this.#schema.parse({});
		const text = JSON.stringify(record);
		if (text !== this.#held) {
			// Writing now would replace a list that is only out of reach.
			if (this.#unread)
				throw new Error(`The ${this.#name} could not be opened`);
			await invoke(`${this.#name}_save`, { content: text });
			this.#held = text;
		}
		this.#last = record;
		return this.#schema.parse({});
	}
}
