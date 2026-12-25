import { SvelteMap } from "svelte/reactivity";

import {
	defaultSettings,
	type Meeting,
	type Person,
	type PersonStatus,
	type PrivateRecords,
	type PrivateSettings,
	type StatusReason,
} from "./model";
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

export type MeetingDraft = Omit<
	Meeting,
	"kind" | "id" | "createdAt" | "updatedAt"
>;

/** Everything here is gone from memory the moment it is hidden. */
export class PrivateHistoryState {
	phase = $state<PrivateHistoryPhase>("checking");
	settings = $state.raw<PrivateSettings>(defaultSettings());
	/** Shown instead of the app until Face ID says who came back. */
	covered = $state(false);

	readonly #people = new SvelteMap<string, Person>();
	readonly #meetings = new SvelteMap<string, Meeting>();
	readonly #byProfile = $derived(
		new Map(
			[...this.#people.values()].flatMap((person) =>
				person.profileId === null ? [] : [[person.profileId, person]],
			),
		),
	);
	#writes: Promise<unknown> = Promise.resolve();
	readonly #store: PrivateHistoryStore;
	readonly #now: () => number;

	constructor({
		store,
		now = Date.now,
	}: {
		store: PrivateHistoryStore;
		now?: () => number;
	}) {
		this.#store = store;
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

	async show(): Promise<void> {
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

	/** Anyone else only finds the app without the private history. */
	async comeBack(): Promise<void> {
		if (!this.covered) return;
		try {
			await this.#store.confirm();
			this.covered = false;
		} catch {
			this.hide();
		}
	}

	recoveryCode(): Promise<string> {
		return this.#store.code();
	}

	async erase(): Promise<void> {
		await this.#queue(() => this.#store.erase());
		this.hide();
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

	async saveMeeting({
		id,
		draft,
		profile,
	}: {
		id: string | null;
		draft: MeetingDraft;
		/** Added to the meeting if he is not in it yet. */
		profile: ProfileOfPerson;
	}): Promise<void> {
		const now = this.#now();
		const person = this.#personFor(profile);
		const known = this.#people.has(person.id);
		if (!known || person.status === null) {
			await this.#savePerson({
				...person,
				status: person.status ?? "met",
				statusAt: person.statusAt ?? now,
			});
		}
		const old = id === null ? undefined : this.#meetings.get(id);
		const meeting: Meeting = {
			...draft,
			kind: "meeting",
			id: old?.id ?? crypto.randomUUID(),
			people: draft.people.includes(person.id)
				? draft.people
				: [...draft.people, person.id],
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
		const settings = { ...this.settings, ...change };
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
		void this.#store.cover(settings.coverInSwitcher).catch(() => undefined);
	}

	#personFor({ profileId, name, photo }: ProfileOfPerson): Person {
		const now = this.#now();
		const known = this.person(profileId);
		return {
			kind: "person",
			id: crypto.randomUUID(),
			profileId,
			status: null,
			statusAt: null,
			reason: null,
			note: "",
			createdAt: now,
			updatedAt: now,
			...known,
			name: name || (known?.name ?? ""),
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
		this.#writes = done.catch(() => undefined);
		return done;
	}
}
