import {
	createPhrase,
	deletePhrase,
	getPhrases,
	type Phrase,
} from "#lib/api/messaging/phrases.ts";
import { getProfile } from "#lib/api/users/profiles.ts";
import {
	preferencesSnapshot,
	setPreferences,
} from "#lib/app-data/preferences.svelte.ts";
import { deepEqual } from "#lib/util/deep-equal.ts";
import {
	addToDevice,
	type DevicePhrase,
	devicePhrases,
	type OtherCopy,
	otherCopies,
	type Phrases,
} from "./model";

const stored = (): Phrases => preferencesSnapshot().phrases;

const save = (phrases: Phrases): Promise<void> => setPreferences({ phrases });

export class PhrasesState {
	readonly #ourProfileId: number;
	#gone = false;
	#loading: Promise<void> | null = null;
	#loaded = $state.raw<Phrase[] | null>(null);
	failure = $state.raw<unknown>(null);
	loading = $state(false);

	constructor(ourProfileId: number) {
		this.#ourProfileId = ourProfileId;
	}

	destroy(): void {
		this.#gone = true;
	}

	/** On the Grindr account, or as they last were when it does not answer. */
	get onAccount(): Phrase[] | null {
		return (
			this.#loaded ??
			stored().copies[String(this.#ourProfileId)]?.phrases ??
			null
		);
	}

	get onDevice(): DevicePhrase[] {
		return devicePhrases(stored());
	}

	get toImport(): OtherCopy[] {
		return otherCopies(stored(), this.#ourProfileId);
	}

	load(): Promise<void> {
		this.#loading ??= this.#load().finally(() => {
			this.#loading = null;
		});
		return this.#loading;
	}

	async #load(): Promise<void> {
		this.loading = true;
		this.failure = null;
		try {
			const phrases = await getPhrases();
			if (this.#gone) return;
			this.#loaded = phrases;
			await this.#keepCopy(phrases);
		} catch (error) {
			console.error(error);
			this.failure = error;
		} finally {
			this.loading = false;
		}
	}

	/** For the other accounts on this device, which can import them. */
	async #keepCopy(phrases: Phrase[]): Promise<void> {
		const key = String(this.#ourProfileId);
		const known = stored().copies[key];
		if (known !== undefined && deepEqual(known.phrases, phrases)) return;
		if (known === undefined && phrases.length === 0) return;
		const name = await getProfile(this.#ourProfileId)
			.then(({ displayName }) => displayName)
			.catch(() => known?.name ?? null);
		if (this.#gone) return;
		const now = stored();
		const copy = { name, phrases, at: Date.now() };
		await save({ ...now, copies: { ...now.copies, [key]: copy } });
	}

	async #reload(): Promise<void> {
		// One that started before the change would bring back the old list.
		await this.#loading;
		await this.load();
	}

	async addToAccount(text: string): Promise<void> {
		await createPhrase(text);
		await this.#reload();
	}

	async addToDevice(texts: readonly string[]): Promise<number> {
		const { phrases, added } = addToDevice({
			...{ phrases: stored(), texts, now: Date.now() },
			newId: () => crypto.randomUUID(),
		});
		if (added > 0) await save(phrases);
		return added;
	}

	/** Grindr can not change one, so the new text comes first. */
	async changeOnAccount({ id, text }: Phrase): Promise<void> {
		await createPhrase(text);
		try {
			await deletePhrase(id);
		} finally {
			await this.#reload();
		}
	}

	async removeFromAccount(id: string): Promise<void> {
		await deletePhrase(id);
		await this.#reload();
	}

	/** Null takes it away. */
	async setOnDevice({
		id,
		text,
	}: {
		id: string;
		text: string | null;
	}): Promise<void> {
		const phrases = stored();
		const known = phrases.device[id];
		if (known === undefined) return;
		const device = {
			...phrases.device,
			[id]: { ...known, text, at: Date.now() },
		};
		await save({ ...phrases, device });
	}
}
