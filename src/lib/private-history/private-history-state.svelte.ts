import { SvelteMap } from "svelte/reactivity";

import {
	defaultSettings,
	type Meeting,
	type Person,
	type PersonMedia,
	personSchema,
	type PersonStatus,
	type PrivateRecords,
	type PrivateSettings,
	type StatusReason,
	forType,
	type Relation,
	type Tastes,
} from "./model";
import type { PickedMedia } from "#lib/platform/media-picker.ts";
import type { HistoryFacts } from "./history-filter";
import {
	type KeyProtection,
	PrivateHistoryError,
	type PrivateHistoryStore,
} from "./store";

export type PrivateHistoryPhase =
	| "checking"
	| "unavailable"
	| "new"
	| "hidden"
	| "keyLost"
	| "open";

export type ProfileOfPerson = {
	profileId: number;
	name: string | null;
	photo: string | null;
};

export type PersonDetails = Pick<
	Person,
	| "name"
	| "phone"
	| "address"
	| "note"
	| "archived"
	| "body"
	| "picture"
	| "relation"
	| "tastes"
>;

export type MeetingDraft = Omit<
	Meeting,
	"kind" | "id" | "createdAt" | "updatedAt"
>;

/** Whether it shows by itself, kept when the app is closed. */
export type OnMemory = { on: boolean };

/** Everything here is gone from memory the moment it is hidden. */
export class PrivateHistoryState {
	phase = $state<PrivateHistoryPhase>("checking");
	settings = $state.raw<PrivateSettings>(defaultSettings());
	/** Shown instead of the app until Face ID says who came back. */
	covered = $state(false);

	/** Counts what was written, for whoever copies it elsewhere. */
	changes = $state(0);

	readonly #people = new SvelteMap<string, Person>();
	readonly #meetings = new SvelteMap<string, Meeting>();
	readonly #byProfile = $derived(
		new Map(
			[...this.#people.values()].flatMap((person) =>
				person.profileId === null ? [] : [[person.profileId, person]],
			),
		),
	);
	readonly #met = $derived(
		new Set(
			[...this.#meetings.values()].flatMap(({ type, people }) =>
				type === "hi" ? [] : people,
			),
		),
	);
	#writes: Promise<unknown> = Promise.resolve();
	readonly #store: PrivateHistoryStore;
	readonly #now: () => number;
	readonly #memory: OnMemory;
	#showing: Promise<void> | null = null;
	#again: Promise<void> | null = null;
	#returning: Promise<void> | null = null;
	/** Face ID said no, or could not be shown. */
	#asked = false;
	#staying: Promise<void> = Promise.resolve();

	constructor({
		store,
		now = Date.now,
		memory = { on: false },
	}: {
		store: PrivateHistoryStore;
		now?: () => number;
		memory?: OnMemory;
	}) {
		this.#store = store;
		this.#memory = memory;
		this.#now = now;
	}

	get open(): boolean {
		return this.phase === "open";
	}

	get meetingCount(): number {
		return this.#meetings.size;
	}

	get personCount(): number {
		return this.#people.size;
	}

	get people(): Person[] {
		return [...this.#people.values()];
	}

	/** Newest first. */
	get meetings(): Meeting[] {
		return [...this.#meetings.values()].sort((a, b) => b.at - a.at);
	}

	async check(): Promise<void> {
		if (this.phase !== "checking") return;
		const { available, setUp } = await this.#store.state();
		if (this.phase !== "checking") return;
		if (!available) this.phase = "unavailable";
		else this.phase = setUp ? "hidden" : "new";
	}

	/** Answers the recovery code. */
	async setUp(): Promise<string> {
		const code = await this.#store.setUp(this.#protection());
		this.#show({
			people: [],
			meetings: [],
			settings: defaultSettings(),
		});
		await this.#write(this.settings);
		return code;
	}

	show(): Promise<void> {
		// Both the start of the app and its page may ask, for one Face ID.
		this.#showing ??= this.#unlock().finally(() => (this.#showing = null));
		return this.#showing;
	}

	/** The app is on screen again, so Face ID may be asked for once more. */
	mayAskAgain(): void {
		this.#asked = false;
	}

	/**
	 * Until it shows, unless he turned it off. It asks nothing, only someone
	 * who wants to be asked on coming back is asked here as well.
	 */
	showAgain(): Promise<void> {
		this.#again ??= this.#openAgain().finally(() => (this.#again = null));
		return this.#again;
	}

	async #openAgain(): Promise<void> {
		if (!this.#memory.on || this.open || this.#asked) return;
		const records = await this.#store.reopen();
		if (this.open) return;
		if (!this.#memory.on) {
			// Turned off in the meantime.
			await this.#store.lock();
			return;
		}
		if (records === null) {
			// From a version that always asked. After that one time it stays.
			await this.check();
			if (this.phase !== "hidden") return;
			this.#asked = true;
			await this.show();
			return;
		}
		// Whatever the phase: the sync may be looking at the same moment.
		this.#show(records);
		this.leave();
		await this.comeBack();
	}

	/** By the switch or a shake. Only Face ID turns it on again. */
	turnOff(): void {
		this.#stay(false);
		this.hide();
	}

	/** One after another, so that the last word counts. */
	#stay(on: boolean): void {
		this.#memory.on = on;
		this.#staying = this.#staying
			.then(() => this.#store.stay(on))
			.catch((error: unknown) => console.error(error));
	}

	async #unlock(): Promise<void> {
		if (this.open) return;
		try {
			this.#show(await this.#store.unlock());
		} catch (error) {
			if (
				error instanceof PrivateHistoryError &&
				error.kind === "keyLost"
			) {
				this.phase = "keyLost";
			}
			throw error;
		}
	}

	/** After a backup or another device may have added something. */
	async renew({ changed }: { changed: boolean }): Promise<void> {
		if (!this.open) {
			// It may only now be set up, by the backup.
			this.phase = "checking";
			return this.check();
		}
		if (!changed) return;
		const records = await this.#queue(() => this.#store.reload());
		if (!this.open) return;
		this.#show(records);
		await this.joinDoubles();
	}

	/** Two devices may both have added the same person from Grindr. */
	async joinDoubles(): Promise<void> {
		const byProfile = Map.groupBy(
			[...this.#people.values()].filter(
				({ profileId }) => profileId !== null,
			),
			({ profileId }) => profileId,
		);
		for (const doubles of byProfile.values()) {
			if (doubles.length < 2) continue;
			// The same choice on every device.
			const [kept, ...others] = doubles.sort(
				(a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id),
			);
			for (const other of others) {
				await this.#join({ kept: kept!.id, other });
			}
		}
	}

	async #join({
		kept,
		other,
	}: {
		kept: string;
		other: Person;
	}): Promise<void> {
		const person = this.#people.get(kept);
		if (person === undefined) return;
		const latest = (other.statusAt ?? 0) > (person.statusAt ?? 0);
		const { status, statusAt, reason } = latest ? other : person;
		await this.#savePerson({
			...person,
			...{ status, statusAt, reason },
			relation: person.relation ?? other.relation,
			name: person.name || other.name,
			phone: person.phone || other.phone,
			address: person.address || other.address,
			note: [...new Set([person.note, other.note])]
				.filter((note) => note !== "")
				.join("\n"),
			body: {
				size: person.body.size ?? other.body.size,
				shape: person.body.shape ?? other.body.shape,
				thickness: person.body.thickness ?? other.body.thickness,
				looks: person.body.looks ?? other.body.looks,
			},
			tastes: { ...other.tastes, ...person.tastes },
			archived: person.archived && other.archived,
			picture: person.picture ?? other.picture,
			media: [...person.media, ...other.media],
		});
		for (const meeting of this.meetingsWith(other.id)) {
			const people = [
				...new Set(
					meeting.people.map((id) => (id === other.id ? kept : id)),
				),
			];
			const moved = { ...meeting, people, updatedAt: this.#now() };
			await this.#write(moved);
			if (this.open) this.#meetings.set(moved.id, moved);
		}
		await this.#queue(() => this.#store.remove(other));
		this.#people.delete(other.id);
	}

	async recover(code: string): Promise<void> {
		this.#show(
			await this.#store.recover({ code, protection: this.#protection() }),
		);
	}

	hide(): void {
		if (!this.open) return;
		this.phase = "hidden";
		this.covered = false;
		this.#people.clear();
		this.#meetings.clear();
		this.settings = defaultSettings();
		// Whatever is still being saved needs the key.
		void this.#queue(() =>
			this.open ? Promise.resolve() : this.#store.lock(),
		).catch(() => undefined);
	}

	/** Covers the app as it goes to the background. */
	leave(): void {
		if (this.open && this.settings.confirmOnReturn) this.covered = true;
	}

	/**
	 * Anyone else only finds the app without the private history. It is not
	 * turned off by that, so the next time asks again. The return itself and
	 * every tap on the button wait for the same Face ID.
	 */
	comeBack(): Promise<void> {
		this.#returning ??= this.#confirm().finally(
			() => (this.#returning = null),
		);
		return this.#returning;
	}

	async #confirm(): Promise<void> {
		if (!this.covered) return;
		try {
			await this.#store.confirm();
			this.covered = false;
		} catch {
			this.#asked = true;
			this.hide();
		}
	}

	/** After the key was replaced by that of another device. */
	async keepProtection(): Promise<void> {
		if (!this.open) return;
		await this.#queue(() => this.#store.protect(this.#protection()));
	}

	recoveryCode(): Promise<string> {
		return this.#store.code();
	}

	async erase(): Promise<void> {
		await this.#queue(() => this.#store.erase());
		this.turnOff();
		this.phase = "new";
	}

	person(profileId: number): Person | null {
		return this.#byProfile.get(profileId) ?? null;
	}

	personById(id: string): Person | null {
		return this.#people.get(id) ?? null;
	}

	statusOf(profileId: number | null | undefined): PersonStatus | null {
		if (profileId === null || profileId === undefined) return null;
		return this.person(profileId)?.status ?? null;
	}

	/** What stands for him in the grid and the inbox. */
	markOf(
		profileId: number | null | undefined,
	): PersonStatus | Relation | null {
		if (profileId === null || profileId === undefined) return null;
		const person = this.person(profileId);
		if (person?.relation === "partner") return "partner";
		return person?.status ?? person?.relation ?? null;
	}

	/** In place of the star, wherever people are shown outside the inbox. */
	gridMarkOf(profileId: number | null): PersonStatus | Relation | null {
		return this.settings.showInGrid ? this.markOf(profileId) : null;
	}

	async setRelation({
		profile,
		relation,
	}: {
		profile: ProfileOfPerson;
		relation: Relation | null;
	}): Promise<void> {
		await this.#savePerson({ ...this.#personFor(profile), relation });
	}

	async setTastes({
		profile,
		tastes,
	}: {
		profile: ProfileOfPerson;
		tastes: Tastes;
	}): Promise<void> {
		await this.#savePerson({ ...this.#personFor(profile), tastes });
	}

	/** What a filter needs to know, someone marked as met included. */
	factsOf(profileId: number | undefined): HistoryFacts {
		const person = profileId === undefined ? null : this.person(profileId);
		return {
			hookedUp:
				person !== null &&
				(person.status === "met" || this.#met.has(person.id)),
			status: person?.status ?? null,
			relation: person?.relation ?? null,
			inJournal: person !== null,
		};
	}

	/** Newest first. */
	meetingsWith(personId: string): Meeting[] {
		return [...this.#meetings.values()]
			.filter(({ people }) => people.includes(personId))
			.sort((a, b) => b.at - a.at);
	}

	async setStatus({
		profile,
		status,
		reason = null,
		note,
	}: {
		profile: ProfileOfPerson;
		status: PersonStatus | null;
		reason?: StatusReason | null;
		note?: string;
	}): Promise<void> {
		const person = this.#personFor(profile);
		const changed = person.status !== status;
		await this.#savePerson({
			...person,
			status,
			statusAt: changed ? this.#now() : person.statusAt,
			reason,
			note: note ?? person.note,
		});
	}

	/** Whoever gets blocked is no one to meet. Which of the two said so stays. */
	async noteBlocked(profile: ProfileOfPerson): Promise<void> {
		if (!this.open) return;
		const status = this.statusOf(profile.profileId);
		if (status === "notForMe" || status === "notIntoMe") return;
		await this.setStatus({ profile, status: "notForMe" });
	}

	/**
	 * Notes who was blocked since the last look, also while this was hidden or
	 * in another app. Those from before the first look stay as they are.
	 */
	async lookAtBlocks({
		account,
		blocked,
		profileOf,
	}: {
		account: number;
		blocked: readonly number[];
		profileOf: (profileId: number) => ProfileOfPerson;
	}): Promise<void> {
		if (!this.open) return;
		const before = this.settings.blocks[account];
		const known = new Set(before);
		const added = blocked.filter((id) => !known.has(id));
		if (before !== undefined)
			for (const id of added) await this.noteBlocked(profileOf(id));
		if (
			!this.open ||
			(before?.length === blocked.length && added.length === 0)
		)
			return;
		await this.updateSettings({
			blocks: { ...this.settings.blocks, [account]: [...blocked] },
		});
	}

	/** Finds or adds someone from Grindr and answers his id. */
	async addProfile(profile: ProfileOfPerson): Promise<string> {
		const known = this.person(profile.profileId);
		if (known !== null) return known.id;
		const person = this.#personFor(profile);
		await this.#savePerson(person);
		return person.id;
	}

	/** Adds someone who is not on Grindr and answers his id. */
	async addPerson(name: string): Promise<string> {
		const person: Person = { ...this.#newPerson(), name };
		await this.#savePerson(person);
		return person.id;
	}

	async updatePerson({
		id,
		details,
	}: {
		id: string;
		details: Partial<PersonDetails>;
	}): Promise<void> {
		const person = this.#people.get(id);
		if (person !== undefined)
			await this.#savePerson({ ...person, ...details });
	}

	/** Takes him out of every meeting, and drops those with nobody left. */
	async removePerson(person: Person): Promise<void> {
		for (const meeting of this.meetingsWith(person.id)) {
			const people = meeting.people.filter((id) => id !== person.id);
			if (people.length === 0 && meeting.unknownPeople === 0) {
				await this.removeMeeting(meeting);
				continue;
			}
			const kept = { ...meeting, people, updatedAt: this.#now() };
			await this.#write(kept);
			if (this.open) this.#meetings.set(kept.id, kept);
		}
		for (const { id } of person.media) await this.#dropMedia(id);
		await this.#queue(() => this.#store.remove(person));
		this.#people.delete(person.id);
	}

	/** Gives the id under which it now lies in his album. */
	async addMedia({
		personId,
		media,
	}: {
		personId: string;
		media: PickedMedia;
	}): Promise<string> {
		const id = crypto.randomUUID();
		await this.keepMedia({
			...{ personId, id },
			seal: () => this.#store.addMedia({ id, media }),
		});
		return id;
	}

	/** Puts into his album what `seal` stores under this id. */
	async keepMedia({
		personId,
		id,
		seal,
	}: {
		personId: string;
		id: string;
		seal: () => Promise<Omit<PersonMedia, "id" | "addedAt">>;
	}): Promise<void> {
		const added = await this.#queue(seal);
		const person = this.#people.get(personId);
		// Hidden or deleted while it was copied.
		if (person === undefined) return this.#dropMedia(id);
		await this.#savePerson({
			...person,
			media: [...person.media, { id, ...added, addedAt: this.#now() }],
		});
	}

	/** Adds records of another app. Those already here stay as they are. */
	async addRecords({
		people,
		meetings,
	}: {
		people: readonly Person[];
		meetings: readonly Meeting[];
	}): Promise<void> {
		for (const person of people) {
			if (!this.#people.has(person.id)) await this.#savePerson(person);
		}
		for (const meeting of meetings) {
			if (this.#meetings.has(meeting.id)) continue;
			await this.#write(meeting);
			if (this.open) this.#meetings.set(meeting.id, meeting);
		}
	}

	/** Someone who was added by hand turns out to have a profile. */
	async link({
		personId,
		profile,
	}: {
		personId: string;
		profile: ProfileOfPerson;
	}): Promise<void> {
		const person = this.#people.get(personId);
		if (person === undefined) return;
		await this.#savePerson({
			...person,
			profileId: profile.profileId,
			name: person.name || (profile.name ?? ""),
			photo: profile.photo ?? person.photo,
		});
		await this.joinDoubles();
	}

	/**
	 * Someone from the journal turns out to be behind this profile. What was
	 * noted on the profile already goes to him, and his own status stays.
	 */
	async linkFromProfile({
		personId,
		profile,
	}: {
		personId: string;
		profile: ProfileOfPerson;
	}): Promise<void> {
		const chosen = this.#people.get(personId);
		if (chosen === undefined) return;
		const before = this.person(profile.profileId);
		await this.link({ personId, profile });
		const person = this.person(profile.profileId);
		if (person === null) return;
		const known = chosen.status === null ? before : chosen;
		await this.#savePerson({
			...person,
			status: known?.status ?? "met",
			statusAt: known?.statusAt ?? this.#now(),
			reason: known?.reason ?? null,
			archived: false,
		});
	}

	async unlink(personId: string): Promise<void> {
		const person = this.#people.get(personId);
		if (person === undefined) return;
		await this.#savePerson({ ...person, profileId: null, photo: null });
	}

	async removeMedia({
		personId,
		mediaId,
	}: {
		personId: string;
		mediaId: string;
	}): Promise<void> {
		const person = this.#people.get(personId);
		if (person === undefined) return;
		await this.#savePerson({
			...person,
			picture: person.picture === mediaId ? null : person.picture,
			media: person.media.filter(({ id }) => id !== mediaId),
		});
		await this.#dropMedia(mediaId);
	}

	#dropMedia(id: string): Promise<void> {
		return this.#queue(() => this.#store.removeMedia(id));
	}

	async saveMeeting({
		id,
		draft,
	}: {
		id: string | null;
		draft: MeetingDraft;
	}): Promise<void> {
		const now = this.#now();
		const old = id === null ? undefined : this.#meetings.get(id);
		// To say hi is not to have met him.
		for (const personId of draft.type === "hi" ? [] : draft.people) {
			const person = this.#people.get(personId);
			if (person === undefined) continue;
			// Once they met, he is no longer someone to meet.
			if (person.status !== null && person.status !== "prospective")
				continue;
			// Only a meeting he was not in before says anything new about him.
			if (old && old.type !== "hi" && old.people.includes(personId))
				continue;
			await this.#savePerson({ ...person, status: "met", statusAt: now });
		}
		const meeting: Meeting = {
			...forType(draft),
			kind: "meeting",
			id: old?.id ?? crypto.randomUUID(),
			createdAt: old?.createdAt ?? now,
			updatedAt: now,
		};
		await this.#write(meeting);
		if (this.open) this.#meetings.set(meeting.id, meeting);
	}

	async removeMeeting(meeting: Meeting): Promise<void> {
		await this.#queue(() => this.#store.remove(meeting));
		this.#meetings.delete(meeting.id);
	}

	async updateSettings(change: Partial<PrivateSettings>): Promise<void> {
		const settings = {
			...this.settings,
			...change,
			updatedAt: this.#now(),
		};
		if (
			settings.allowPasscode !== this.settings.allowPasscode ||
			settings.currentBiometricsOnly !==
				this.settings.currentBiometricsOnly
		) {
			await this.#queue(() =>
				this.#store.protect(this.#protection(settings)),
			);
		}
		await this.#write(settings);
		if (!this.open) return;
		this.settings = settings;
		if (change.enhancedSecurity !== undefined)
			this.#stay(!settings.enhancedSecurity);
		await this.#store.cover(settings.coverInSwitcher);
	}

	#protection(settings = this.settings): KeyProtection {
		return {
			passcode: settings.allowPasscode,
			currentBiometricsOnly: settings.currentBiometricsOnly,
		};
	}

	#show({ people, meetings, settings }: PrivateRecords): void {
		this.#people.clear();
		this.#meetings.clear();
		for (const person of people) this.#people.set(person.id, person);
		for (const meeting of meetings) this.#meetings.set(meeting.id, meeting);
		this.settings = settings;
		this.phase = "open";
		this.#stay(!settings.enhancedSecurity);
		void this.#store.cover(settings.coverInSwitcher).catch(() => undefined);
	}

	#newPerson(): Person {
		const now = this.#now();
		return personSchema.parse({
			kind: "person",
			id: crypto.randomUUID(),
			profileId: null,
			name: "",
			createdAt: now,
			updatedAt: now,
		});
	}

	#personFor({ profileId, name, photo }: ProfileOfPerson): Person {
		const known = this.person(profileId);
		return {
			...(known ?? this.#newPerson()),
			profileId,
			name: known?.name || (name ?? ""),
			photo: photo ?? known?.photo ?? null,
		};
	}

	async #savePerson(person: Person): Promise<void> {
		const saved = { ...person, updatedAt: this.#now() };
		await this.#write(saved);
		if (this.open) this.#people.set(saved.id, saved);
	}

	#write(record: Person | Meeting | PrivateSettings): Promise<void> {
		return this.#queue(() => this.#store.write(record));
	}

	/** One after the other, so that an older version never lands last. */
	#queue<T>(work: () => Promise<T>): Promise<T> {
		const done = this.#writes.then(work, work);
		void done.then(() => (this.changes += 1)).catch(() => undefined);
		this.#writes = done.catch(() => undefined);
		return done;
	}
}
