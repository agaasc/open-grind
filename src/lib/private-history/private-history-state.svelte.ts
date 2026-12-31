import { SvelteMap } from "svelte/reactivity";

import {
	defaultSettings,
	type Meeting,
	type Mark,
	type No,
	type Person,
	type PersonMedia,
	personSchema,
	type Plan,
	type PrivateRecord,
	type PrivateRecords,
	type PrivateSettings,
	forKind,
	isMeet,
	type Relation,
	type Tastes,
} from "./model";
import { VERSION } from "./words";
import type { PickedMedia } from "#lib/platform/media-picker.ts";
import { dayKey } from "./calendar";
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

/** What he can note about someone. What is left out stays. */
export type Noted = {
	step?: Person["step"] | undefined;
	verdict?: Person["verdict"] | undefined;
	relation?: Person["relation"] | undefined;
	note?: string | undefined;
	no?: (Pick<No, "by"> & { reason?: No["reason"] }) | null | undefined;
};

type Own = "kind" | "v" | "before" | "id" | "createdAt" | "updatedAt";
export type MeetingDraft = Omit<Meeting, Own>;
export type PlanDraft = Omit<Plan, Own>;

/** Another device that is not updated yet may send old ones day after day. */
const BACKUP_AGAIN_MS = 24 * 60 * 60_000;

/** Whether it shows by itself, kept when the app is closed. */
export type OnMemory = { on: boolean };

/** Everything here is gone from memory the moment it is hidden. */
export class PrivateHistoryState {
	phase = $state<PrivateHistoryPhase>("checking");
	settings = $state.raw<PrivateSettings>(defaultSettings());
	/** Shown instead of the app until Face ID says who came back. */
	covered = $state(false);

	#marks = $state(true);
	/** Those of an earlier version that are not written anew yet. */
	#upgraded: PrivateRecord[] = [];
	/** Whether some are, for whoever makes the backup before. */
	outdated = $state(false);

	/** Counts how often it was opened, for a lock that belongs to one time. */
	opened = $state(0);

	/** Counts what was written, for whoever copies it elsewhere. */
	changes = $state(0);

	readonly #people = new SvelteMap<string, Person>();
	readonly #meetings = new SvelteMap<string, Meeting>();
	readonly #plans = new SvelteMap<string, Plan>();
	readonly #byProfile = $derived(
		new Map(
			[...this.#people.values()].flatMap((person) =>
				person.profileId === null ? [] : [[person.profileId, person]],
			),
		),
	);
	readonly #met = $derived(
		new Set(
			[...this.#meetings.values()].flatMap((meeting) =>
				isMeet(meeting) ? meeting.people : [],
			),
		),
	);
	readonly #planned = $derived(
		new Set(
			[...this.#plans.values()].flatMap(({ outcome, people }) =>
				outcome === null ? people : [],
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

	/** Its records are here, for the Meets tab at least. */
	get loaded(): boolean {
		return this.phase === "open";
	}

	/** They also show on profiles, in Browse and in the chats. */
	get open(): boolean {
		return this.loaded && this.#marks;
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

	get plans(): Plan[] {
		return [...this.#plans.values()];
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
			...{ people: [], meetings: [], plans: [], upgraded: [] },
			settings: defaultSettings(),
		});
		await this.#write(this.settings);
		return code;
	}

	/** Without the marks it is only for the Meets tab. */
	show({ marks = true }: { marks?: boolean } = {}): Promise<void> {
		// Both the start of the app and its page may ask, for one Face ID.
		this.#showing ??= this.#unlock(marks).finally(
			() => (this.#showing = null),
		);
		return this.#showing;
	}

	/** Face ID once more, while it is open. */
	confirm(): Promise<void> {
		return this.#store.confirm();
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
		if (!this.#memory.on || this.loaded || this.#asked) return;
		const records = await this.#store.reopen();
		if (this.loaded) return;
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

	async #unlock(marks: boolean): Promise<void> {
		if (this.loaded) {
			if (!marks || this.#marks) return;
			await this.#store.confirm();
			if (!this.loaded) return;
			this.#marks = true;
			this.#stay(!this.settings.enhancedSecurity);
			return;
		}
		try {
			this.#show(await this.#store.unlock(), { marks });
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
		if (!this.loaded) {
			// It may only now be set up, by the backup.
			this.phase = "checking";
			return this.check();
		}
		if (!changed) return;
		const records = await this.#queue(() => this.#store.reload());
		if (!this.loaded) return;
		this.#show(records, { marks: this.#marks });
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
		const { step, stepAt } =
			(other.stepAt ?? 0) > (person.stepAt ?? 0) ? other : person;
		const no =
			person.no === null ||
			(other.no !== null && (other.no.at ?? 0) > (person.no.at ?? 0))
				? other.no
				: person.no;
		await this.#savePerson({
			...person,
			...{ step, stepAt, no },
			met: person.met || other.met,
			metAt: person.metAt ?? other.metAt,
			verdict: person.verdict ?? other.verdict,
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
			if (this.loaded) this.#meetings.set(moved.id, moved);
		}
		for (const plan of this.plansWith(other.id)) {
			const people = [
				...new Set(
					plan.people.map((id) => (id === other.id ? kept : id)),
				),
			];
			await this.#savePlan({ ...plan, people });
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
		if (!this.loaded) return;
		this.phase = "hidden";
		this.covered = false;
		this.#people.clear();
		this.#meetings.clear();
		this.#plans.clear();
		this.#upgraded = [];
		this.outdated = false;
		this.settings = defaultSettings();
		// Whatever is still being saved needs the key.
		void this.#queue(() =>
			this.loaded ? Promise.resolve() : this.#store.lock(),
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
		if (!this.loaded) return;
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

	/** What stands for him in the grid and the inbox. */
	markOf(profileId: number | null | undefined): Mark | null {
		if (profileId === null || profileId === undefined || !this.open)
			return null;
		const person = this.person(profileId);
		return person === null ? null : this.markOfPerson(person);
	}

	markOfPerson(person: Person): Mark | null {
		if (this.#planned.has(person.id)) return "planned";
		if (person.verdict === "never") return "never";
		if (person.verdict === "again" || person.verdict === "regular")
			return "again";
		return this.hasMet(person) ? "met" : null;
	}

	hasMet({ id, met, verdict }: Person): boolean {
		return met || verdict !== null || this.#met.has(id);
	}

	isPlanned({ id }: Person): boolean {
		return this.#planned.has(id);
	}

	/** In place of the star, wherever people are shown outside the inbox. */
	gridMarkOf(profileId: number | null): Mark | null {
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

	/** What a filter needs to know. */
	factsOf(profileId: number | undefined): HistoryFacts {
		const person = profileId === undefined ? null : this.person(profileId);
		return {
			met: person !== null && this.hasMet(person),
			planned: person !== null && this.isPlanned(person),
			step: person?.step ?? null,
			verdict: person?.verdict ?? null,
			no: person?.no?.by ?? null,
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

	/** Finds or adds him, and notes this about him. */
	async note({
		profile,
		details,
	}: {
		profile: ProfileOfPerson;
		details: Noted;
	}): Promise<void> {
		await this.#savePerson(
			this.#noted({ person: this.#personFor(profile), details }),
		);
	}

	/** The times are kept, and one thing can take back another. */
	#noted({ person, details }: { person: Person; details: Noted }): Person {
		const now = this.#now();
		const noted = { ...person };
		if (details.relation !== undefined) noted.relation = details.relation;
		if (details.note !== undefined) noted.note = details.note;
		if (details.step !== undefined && details.step !== person.step) {
			noted.step = details.step;
			noted.stepAt = now;
			// Whom he wants to meet is no longer a no.
			if (details.step !== null) noted.no = null;
		}
		if (details.verdict !== undefined) noted.verdict = details.verdict;
		if (details.no !== undefined) {
			const { no } = details;
			noted.no =
				no === null
					? null
					: {
							reason: null,
							...no,
							at: no.by === person.no?.by ? person.no.at : now,
						};
		}
		return noted;
	}

	/** Whoever gets blocked is no one to meet. Which of the two said so stays. */
	async noteBlocked(profile: ProfileOfPerson): Promise<void> {
		if (!this.loaded) return;
		if (this.person(profile.profileId)?.no) return;
		await this.note({ profile, details: { no: { by: "me" } } });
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
		if (!this.loaded) return;
		const before = this.settings.blocks[account];
		const known = new Set(before);
		const added = blocked.filter((id) => !known.has(id));
		if (before !== undefined)
			for (const id of added) await this.noteBlocked(profileOf(id));
		if (
			!this.loaded ||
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
		details: Partial<PersonDetails> & Noted;
	}): Promise<void> {
		const person = this.#people.get(id);
		if (person === undefined) return;
		const { step, verdict, no, ...plain } = details;
		await this.#savePerson(
			this.#noted({
				person: { ...person, ...plain },
				details: { step, verdict, no },
			}),
		);
	}

	/**
	 * Takes him out of every meeting, and drops those with nobody left. A photo
	 * that shows with someone else as well goes to that one.
	 */
	async removePerson(
		person: Person,
		heirOf: (mediaId: string) => string | null = () => null,
	): Promise<void> {
		for (const meeting of this.meetingsWith(person.id)) {
			const people = meeting.people.filter((id) => id !== person.id);
			if (people.length === 0 && meeting.unknownPeople === 0) {
				await this.removeMeeting(meeting);
				continue;
			}
			const kept = { ...meeting, people, updatedAt: this.#now() };
			await this.#write(kept);
			if (this.loaded) this.#meetings.set(kept.id, kept);
		}
		for (const plan of this.plansWith(person.id)) {
			const people = plan.people.filter((id) => id !== person.id);
			if (people.length === 0 && plan.unknownPeople === 0)
				await this.removePlan(plan);
			else await this.#savePlan({ ...plan, people });
		}
		for (const media of person.media) {
			const heir = this.#people.get(heirOf(media.id) ?? "");
			if (heir === undefined || heir.id === person.id) {
				await this.#dropMedia(media.id);
				continue;
			}
			const richer = {
				...heir,
				media: [...heir.media, media],
				updatedAt: this.#now(),
			};
			await this.#write(richer);
			if (this.loaded) this.#people.set(richer.id, richer);
		}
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
			if (this.loaded) this.#meetings.set(meeting.id, meeting);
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
	 * noted on the profile already goes to him, and what he had stays.
	 */
	async linkFromProfile({
		personId,
		profile,
	}: {
		personId: string;
		profile: ProfileOfPerson;
	}): Promise<void> {
		if (!this.#people.has(personId)) return;
		await this.link({ personId, profile });
		const person = this.person(profile.profileId);
		if (person === null) return;
		await this.#savePerson({ ...person, archived: false });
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

	/** Answers its id. */
	async saveMeeting({
		id,
		draft,
	}: {
		id: string | null;
		draft: MeetingDraft;
	}): Promise<string> {
		const now = this.#now();
		const old = id === null ? undefined : this.#meetings.get(id);
		for (const personId of isMeet(draft) ? draft.people : []) {
			const person = this.#people.get(personId);
			// Once they met, he is no longer someone to meet.
			if (person === undefined || person.step === null) continue;
			// Only a meeting he was not in before says anything new about him.
			if (old && isMeet(old) && old.people.includes(personId)) continue;
			await this.#savePerson({ ...person, step: null, stepAt: now });
		}
		const meeting: Meeting = {
			...forKind(draft),
			kind: "meeting",
			v: VERSION,
			before: old?.before,
			id: old?.id ?? crypto.randomUUID(),
			createdAt: old?.createdAt ?? now,
			updatedAt: now,
		};
		await this.#write(meeting);
		if (this.loaded) this.#meetings.set(meeting.id, meeting);
		return meeting.id;
	}

	/** Once a day is enough. */
	async sayHi(profile: ProfileOfPerson): Promise<void> {
		const id = await this.addProfile(profile);
		const at = this.#now();
		const today = this.meetingsWith(id).some(
			(meeting) => !isMeet(meeting) && dayKey(meeting.at) === dayKey(at),
		);
		if (today) return;
		await this.saveMeeting({
			id: null,
			draft: {
				...{ what: ["hi"], at, people: [id], unknownPeople: 0 },
				...{ protection: null, stars: 0, did: [] },
				...{ place: "", address: "", note: "" },
			},
		});
	}

	async removeMeeting(meeting: Meeting): Promise<void> {
		await this.#queue(() => this.#store.remove(meeting));
		this.#meetings.delete(meeting.id);
	}

	/** With someone, those that are over as well. */
	plansWith(personId: string): Plan[] {
		return [...this.#plans.values()].filter(({ people }) =>
			people.includes(personId),
		);
	}

	planById(id: string): Plan | null {
		return this.#plans.get(id) ?? null;
	}

	/** Answers its id. */
	async savePlan({
		id,
		draft,
	}: {
		id: string | null;
		draft: PlanDraft;
	}): Promise<string> {
		const now = this.#now();
		const old = id === null ? undefined : this.#plans.get(id);
		const plan: Plan = {
			...draft,
			kind: "plan",
			v: VERSION,
			id: old?.id ?? crypto.randomUUID(),
			createdAt: old?.createdAt ?? now,
			updatedAt: now,
		};
		await this.#savePlan(plan);
		// Whom he makes plans with is no longer a no.
		for (const personId of plan.outcome === null ? plan.people : []) {
			const person = this.#people.get(personId);
			if (person?.no) await this.#savePerson({ ...person, no: null });
		}
		return plan.id;
	}

	async removePlan(plan: Plan): Promise<void> {
		await this.#queue(() => this.#store.remove(plan));
		this.#plans.delete(plan.id);
	}

	/**
	 * Writes the records of an earlier version as they are now, after a backup
	 * of how they were. Until that works, they stay on the device as they are.
	 */
	async finishUpgrade({
		backup,
		bothWrote,
	}: {
		backup: () => Promise<void>;
		bothWrote: (profileId: number) => boolean;
	}): Promise<void> {
		if (!this.loaded || this.#upgraded.length === 0) return;
		const { upgradedAt } = this.settings;
		if (upgradedAt === null || this.#now() - upgradedAt > BACKUP_AGAIN_MS)
			await this.#queue(backup);
		if (!this.loaded) return;
		const upgraded = this.#upgraded;
		this.#upgraded = [];
		this.outdated = false;
		for (const { kind, ...of } of upgraded) {
			if (!this.loaded) return;
			if (kind === "settings" || !("id" in of)) continue;
			// As it is now: he may have changed or deleted it in the meantime.
			if (kind === "meeting") {
				const meeting = this.#meetings.get(of.id);
				if (meeting !== undefined) await this.#write(meeting);
				continue;
			}
			const person = this.#people.get(of.id);
			if (person === undefined) continue;
			const talking =
				person.before?.["status"] === "prospective" &&
				person.step === "like" &&
				person.profileId !== null &&
				bothWrote(person.profileId);
			const now: Person = talking
				? { ...person, step: "talking" }
				: person;
			await this.#write(now);
			if (this.loaded) this.#people.set(now.id, now);
		}
		if (this.loaded) await this.updateSettings({ upgradedAt: this.#now() });
	}

	async #savePlan(plan: Plan): Promise<void> {
		const saved = { ...plan, updatedAt: this.#now() };
		await this.#write(saved);
		if (this.loaded) this.#plans.set(saved.id, saved);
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
		if (!this.loaded) return;
		this.settings = settings;
		if (change.enhancedSecurity !== undefined && this.#marks)
			this.#stay(!settings.enhancedSecurity);
		await this.#store.cover(settings.coverInSwitcher);
	}

	#protection(settings = this.settings): KeyProtection {
		return {
			passcode: settings.allowPasscode,
			currentBiometricsOnly: settings.currentBiometricsOnly,
		};
	}

	#show(
		{ people, meetings, plans, settings, upgraded }: PrivateRecords,
		{ marks = true }: { marks?: boolean } = {},
	): void {
		this.#people.clear();
		this.#meetings.clear();
		this.#plans.clear();
		for (const person of people) this.#people.set(person.id, person);
		for (const meeting of meetings) this.#meetings.set(meeting.id, meeting);
		for (const plan of plans) this.#plans.set(plan.id, plan);
		this.settings = settings;
		this.#marks = marks;
		if (!this.loaded) this.opened += 1;
		this.phase = "open";
		this.#upgraded = upgraded;
		this.outdated = upgraded.length > 0;
		if (marks) this.#stay(!settings.enhancedSecurity);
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
		if (this.loaded) this.#people.set(saved.id, saved);
	}

	#write(record: PrivateRecord): Promise<void> {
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
