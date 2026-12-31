import { deepEqual } from "#lib/util/deep-equal.ts";
import { whenNotTyping } from "#lib/util/unhurried.ts";
import { profilePhotoAddress } from "#lib/util/media.ts";
import {
	afterSeeing,
	forgettable,
	type SavedGrid,
	type SavedProfile,
	type Seen,
	thumbId,
} from "./model";
import type { SavedProfilesStore, SavedRecord } from "./store";

const WRITE_DELAY_MS = 3000;
const PHOTO_EVERY_MS = 400;
type Photo = { profileId: number; id: string; url: string };

export class SavedProfilesState {
	/** Goes up with every change, because the list itself is not watched. */
	version = $state(0);
	loaded = $state(false);

	#profiles = new Map<number, SavedProfile>();
	#grids = new Map<number, SavedGrid>();
	#store: SavedProfilesStore;
	#enabled: () => boolean;
	#loading: Promise<void> | null = null;
	#dirty = new Map<string, SavedRecord>();
	#timer: ReturnType<typeof setTimeout> | null = null;
	#photos: Photo[] = [];
	#fetching = false;
	#photoWait: number;

	constructor({
		store,
		enabled,
		photoWait = PHOTO_EVERY_MS,
	}: {
		store: SavedProfilesStore;
		enabled: () => boolean;
		photoWait?: number;
	}) {
		this.#store = store;
		this.#enabled = enabled;
		this.#photoWait = photoWait;
	}

	load(): Promise<void> {
		this.#loading ??= this.#store.load().then(
			(records) => {
				for (const record of records) {
					if (record.kind === "grid")
						this.#grids.set(record.account, record);
					else if (!this.#profiles.has(record.id))
						this.#profiles.set(record.id, record);
				}
				this.loaded = true;
				this.version += 1;
				// Nobody sees them again, so what is missing comes now or never.
				for (const profile of this.#profiles.values())
					if (profile.gone || profile.blockedAt !== null)
						this.#wantPhotos(profile, true);
			},
			(error: unknown) => {
				this.#loading = null;
				throw error;
			},
		);
		return this.#loading;
	}

	/** After a backup brought others. */
	async renew(): Promise<void> {
		await this.flush();
		for (const record of await this.#store.load())
			if (record.kind === "profile")
				this.#profiles.set(record.id, record);
		this.version += 1;
	}

	/** What the other app knows, for the one that asks nobody itself. */
	adopt(profiles: readonly SavedProfile[]): void {
		const next = profiles.filter(
			(profile) => !deepEqual(profile, this.#profiles.get(profile.id)),
		);
		for (const profile of next) this.#put(profile);
		if (next.length > 0) this.version += 1;
	}

	get all(): SavedProfile[] {
		void this.version;
		return [...this.#profiles.values()].sort((a, b) => b.seenAt - a.seenAt);
	}

	get count(): number {
		void this.version;
		return this.#profiles.size;
	}

	of(id: number): SavedProfile | null {
		void this.version;
		return this.#profiles.get(id) ?? null;
	}

	/** Nothing is noted before the list is read, or it would be replaced. */
	see(seen: readonly Seen[]): void {
		if (!this.#enabled() || !this.loaded) return;
		const now = Date.now();
		let changed = false;
		for (const one of seen) {
			const known = this.#profiles.get(one.id);
			if (known && one.unlessKnown) continue;
			const next = afterSeeing({ known, seen: one, now });
			this.#wantPhotos(next, one.profile !== undefined);
			if (next === known) continue;
			this.#put(next);
			changed = true;
		}
		if (changed) this.version += 1;
	}

	/** He stays as he was last seen. */
	miss({
		profileId,
		by,
	}: {
		profileId: number;
		by: "us" | "them" | "nobody";
	}): void {
		const known = this.#profiles.get(profileId);
		if (known === undefined) return;
		const at = Date.now();
		if (by === "us") {
			if (known.blockedAt !== null) return;
			this.#put({ ...known, blockedAt: at });
		} else {
			const blocked = by === "them";
			if (known.gone?.blocked === blocked) return;
			this.#put({ ...known, gone: { at, blocked } });
		}
		this.#wantPhotos(known, true);
		this.version += 1;
	}

	unblocked(profileId: number): void {
		const known = this.#profiles.get(profileId);
		if (!known || known.blockedAt === null) return;
		this.#put({ ...known, blockedAt: null });
		this.version += 1;
	}

	noteGrid(grid: Omit<SavedGrid, "kind">): void {
		if (!this.#enabled() || !this.loaded) return;
		const record: SavedGrid = { kind: "grid", ...grid };
		this.#grids.set(grid.account, record);
		this.#write(`grid${grid.account}`, record);
	}

	/** Those who were there last time, without who is gone since. */
	grid({
		account,
		query,
	}: {
		account: number;
		query: string;
	}): SavedProfile[] {
		const grid = this.#grids.get(account);
		if (!this.#enabled() || grid?.query !== query) return [];
		return grid.ids.flatMap((id) => {
			const profile = this.#profiles.get(id);
			return profile && !profile.gone && profile.blockedAt === null
				? [profile]
				: [];
		});
	}

	async forgetOld({
		days,
		chattedWith,
	}: {
		days: number | null;
		chattedWith: ReadonlySet<number>;
	}): Promise<void> {
		const profiles = forgettable({
			...{ profiles: this.#profiles.values(), days, chattedWith },
			now: Date.now(),
		});
		if (profiles.length === 0) return;
		for (const { id } of profiles) {
			this.#profiles.delete(id);
			this.#dirty.delete(`p${id}`);
		}
		this.version += 1;
		await this.#store.remove({
			profiles,
			photos: profiles.flatMap(({ kept }) => kept),
		});
	}

	size(): Promise<number> {
		return this.#store.size();
	}

	async clear(): Promise<void> {
		this.#dirty.clear();
		this.#photos = [];
		this.#profiles.clear();
		this.#grids.clear();
		this.version += 1;
		await this.#store.clear();
	}

	/** Writes what is waiting now. */
	async flush(): Promise<void> {
		if (this.#timer !== null) clearTimeout(this.#timer);
		this.#timer = null;
		const records = [...this.#dirty.values()];
		this.#dirty.clear();
		if (records.length > 0) await this.#store.write(records);
	}

	#put(profile: SavedProfile): void {
		this.#profiles.set(profile.id, profile);
		this.#write(`p${profile.id}`, profile);
	}

	#write(id: string, record: SavedRecord): void {
		this.#dirty.set(id, record);
		this.#timer ??= setTimeout(() => {
			this.flush().catch((error: unknown) => console.error(error));
		}, WRITE_DELAY_MS);
	}

	#wantPhotos({ id: profileId, photos, kept }: SavedProfile, whole: boolean) {
		const wanted = [
			...photos.slice(0, 1).map((hash) => ({
				id: thumbId(hash),
				url: profilePhotoAddress({ mediaHash: hash, size: "thumb" }),
			})),
			...(whole ? photos : []).map((hash) => ({
				id: hash,
				url: profilePhotoAddress({ mediaHash: hash, size: "full" }),
			})),
		];
		const missing = wanted
			.filter(({ id }) => !kept.includes(id))
			.map((photo) => ({ profileId, ...photo }));
		const isIn = (list: Photo[], { id }: Photo) =>
			list.some((one) => one.id === id);
		// Someone who was opened comes before all those from Browse.
		if (whole)
			this.#photos = [
				...missing,
				...this.#photos.filter((one) => !isIn(missing, one)),
			];
		else
			this.#photos.push(
				...missing.filter((one) => !isIn(this.#photos, one)),
			);
		void this.#fetchPhotos();
	}

	/** One after another, so that Grindr's picture server is not rushed. */
	async #fetchPhotos(): Promise<void> {
		if (this.#fetching) return;
		this.#fetching = true;
		try {
			while (this.#enabled()) {
				const photo = this.#photos.shift();
				if (photo === undefined) break;
				await this.#fetchPhoto(photo);
				await new Promise((next) => setTimeout(next, this.#photoWait));
				await whenNotTyping();
			}
		} finally {
			this.#fetching = false;
		}
	}

	async #fetchPhoto({ profileId, id, url }: Photo): Promise<void> {
		try {
			await this.#store.photo({ id, url });
		} catch {
			// The next time he is seen it is tried again.
			return;
		}
		const known = this.#profiles.get(profileId);
		if (known === undefined || known.kept.includes(id)) return;
		// Copies of photos he has taken down make room, unless he is gone.
		const current = new Set(
			known.photos.flatMap((hash) => [hash, thumbId(hash)]),
		);
		const old = known.kept.filter((one) => !current.has(one));
		this.#put({
			...known,
			kept: [...known.kept.filter((one) => current.has(one)), id],
		});
		this.version += 1;
		if (old.length > 0)
			await this.#store
				.remove({ profiles: [], photos: old })
				.catch((error: unknown) => console.error(error));
	}
}
