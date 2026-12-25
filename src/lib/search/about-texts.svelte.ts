import { registerAccountCache } from "#lib/api/account-caches.ts";
import { onProfileLoad } from "#lib/api/users/profile-loads.ts";
import {
	getProfile,
	isUnviewableProfileError,
} from "#lib/api/users/profiles.ts";
import { Pacer } from "#lib/chat-cache/pace.ts";

/** How many profiles one tap may load. */
export const ABOUT_TEXTS_PER_TAP = 30;

/** About Me texts read since launch, kept in memory only. */
export class AboutTexts {
	revision = $state(0);
	loading = $state(false);
	loadedNow = $state(0);
	failed = $state(false);
	// eslint-disable-next-line svelte/prefer-svelte-reactivity -- `revision` announces its changes
	#texts = new Map<number, string>();
	#stopped = false;
	#pacer: Pacer;

	constructor({ pacer = new Pacer() }: { pacer?: Pacer } = {}) {
		this.#pacer = pacer;
	}

	get size(): number {
		void this.revision;
		return this.#texts.size;
	}

	get(profileId: number): string | null {
		void this.revision;
		return this.#texts.get(profileId) ?? null;
	}

	has(profileId: number): boolean {
		void this.revision;
		return this.#texts.has(profileId);
	}

	note({ profileId, about }: { profileId: number; about: string | null }) {
		this.#texts.set(profileId, about ?? "");
		this.revision += 1;
	}

	clear(): void {
		this.stop();
		this.#texts.clear();
		this.revision += 1;
	}

	stop(): void {
		this.#stopped = true;
	}

	/** Reads one profile after another. Never records a profile view. */
	async load(profileIds: readonly number[]): Promise<void> {
		if (this.loading) return;
		this.loading = true;
		this.failed = false;
		this.#stopped = false;
		this.loadedNow = 0;
		try {
			for (const profileId of profileIds.slice(0, ABOUT_TEXTS_PER_TAP)) {
				if (this.loadedNow > 0) await this.#pacer.next();
				if (this.#stopped) break;
				await this.#loadOne(profileId);
				this.loadedNow += 1;
			}
		} catch (error) {
			this.failed = true;
			console.error("Could not read About Me texts", error);
		} finally {
			this.loading = false;
		}
	}

	async #loadOne(profileId: number): Promise<void> {
		try {
			const { aboutMe } = await getProfile(profileId);
			if (!this.#stopped) this.note({ profileId, about: aboutMe });
		} catch (error) {
			if (!isUnviewableProfileError(error)) throw error;
			this.note({ profileId, about: null });
		}
	}
}

export const aboutTexts = new AboutTexts();
onProfileLoad(({ profileId, profile }) =>
	aboutTexts.note({ profileId, about: profile.aboutMe }),
);
registerAccountCache({ reset: () => aboutTexts.clear() });
