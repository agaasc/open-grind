import { ApiError, httpStatusOf } from "#lib/api/api-error.ts";
import { isOutOfReachRefusal } from "#lib/grid/profile-reach.ts";
import {
	countOutcomes,
	type FavoritesList,
	inOrder,
	type MovedPerson,
	type Outcome,
	PER_DAY,
	TEST_SIZE,
	type Transfer,
	transferSchema,
} from "./model";

export type FavoritesApi = {
	/** One page of the favorites, slowly asked for by the caller. */
	list(page: number): Promise<{
		people: Omit<MovedPerson, "note" | "phone">[];
		next: number | null;
	}>;
	notes(): Promise<{ id: number; note: string; phone: string }[]>;
	add(id: number): Promise<void>;
	/** Leaves a note that is already there alone. */
	addNote(person: MovedPerson): Promise<void>;
};

export type TransferStore = {
	load(): Promise<Transfer>;
	save(transfer: Transfer): Promise<void>;
};

const REFUSALS_IN_A_ROW = 3;
const PAGE_PAUSE_MS = 1500;
const MAX_PAGES = 100;

type Verdict = Outcome | "refused" | "offline";

/** What the answer to one request means for this person. */
export function judge(error: unknown): Verdict {
	if (isOutOfReachRefusal(error)) return "waiting";
	const status = httpStatusOf(error);
	if (status === 404 || status === 410) return "failed";
	if (status === 429) return "refused";
	if (error instanceof ApiError) {
		if (error.kind === "Connect" || error.kind === "Http") return "offline";
		if (status !== null && status >= 500) return "offline";
	}
	return "refused";
}

/** Moves favorites from one account to another, one person at a time. */
export class FavoritesTransfer {
	transfer = $state.raw<Transfer>(transferSchema.parse({}));
	loaded = $state(false);
	listing = $state(false);
	found = $state(0);
	readonly #api: FavoritesApi;
	readonly #store: TransferStore;
	readonly #now: () => number;
	readonly #wait: (ms: number) => Promise<void>;
	#busy = false;
	#refusals = 0;

	constructor({
		api,
		store,
		now = Date.now,
		wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
	}: {
		api: FavoritesApi;
		store: TransferStore;
		now?: () => number;
		wait?: (ms: number) => Promise<void>;
	}) {
		this.#api = api;
		this.#store = store;
		this.#now = now;
		this.#wait = wait;
	}

	get counts(): Record<Outcome, number> {
		return countOutcomes(this.transfer);
	}

	get left(): number {
		const { list, done } = this.transfer;
		return (list?.people ?? []).filter(({ id }) => !(id in done)).length;
	}

	get dayFull(): boolean {
		const { day, today } = this.transfer;
		return day === this.#today() && today >= PER_DAY;
	}

	get waiting(): MovedPerson[] {
		const { list, done } = this.transfer;
		return (list?.people ?? []).filter(({ id }) => done[id] === "waiting");
	}

	async load(): Promise<void> {
		if (this.loaded) return;
		this.transfer = await this.#store.load();
		this.loaded = true;
	}

	/** Reads all favorites of the account that is signed in. */
	async collect(ourProfileId: number): Promise<FavoritesList> {
		const people = await this.#listAll();
		const notes = await this.#api.notes();
		for (const { id, note, phone } of notes) {
			const known = people.get(id);
			// A note outlives the favorite, so only favorites keep theirs.
			if (known) people.set(id, { ...known, note, phone });
		}
		const list: FavoritesList = {
			kind: "favorites",
			from: ourProfileId,
			at: this.#now(),
			people: [...people.values()],
		};
		await this.take(list);
		return list;
	}

	async #listAll(): Promise<Map<number, MovedPerson>> {
		if (this.listing) throw new Error("Already listing the favorites");
		this.listing = true;
		this.found = 0;
		try {
			return await this.#listPages();
		} finally {
			this.listing = false;
		}
	}

	async #listPages(): Promise<Map<number, MovedPerson>> {
		const people = new Map<number, MovedPerson>();
		let page: number | null = 0;
		for (let count = 0; page !== null && count < MAX_PAGES; count += 1) {
			if (count > 0) await this.#wait(PAGE_PAUSE_MS);
			const listed = await this.#api.list(page);
			for (const person of listed.people) {
				people.set(person.id, { ...person, note: "", phone: "" });
			}
			this.found = people.size;
			page = listed.next;
		}
		return people;
	}

	/** Keeps a list, from this device or from a file, and starts over. */
	async take(list: FavoritesList): Promise<void> {
		await this.#save(transferSchema.parse({ list }));
	}

	/** Adds them to the account that is signed in now. */
	async start(ourProfileId: number): Promise<void> {
		const { list, into } = this.transfer;
		if (list === null) return;
		this.#refusals = 0;
		if (into === ourProfileId) {
			await this.#save({ ...this.transfer, stopped: null });
			return;
		}
		const already = await this.#listAll();
		await this.#save({
			...this.transfer,
			into: ourProfileId,
			tested: false,
			stopped: null,
			done: Object.fromEntries(
				list.people
					.filter(({ id }) => id === ourProfileId || already.has(id))
					.map(({ id }) => [id, "already" as const]),
			),
		});
	}

	async pause(): Promise<void> {
		await this.#save({ ...this.transfer, stopped: "paused" });
	}

	async clear(): Promise<void> {
		await this.#save(transferSchema.parse({}));
	}

	/**
	 * One more person, if it may go on. Someone from the waiting list who is
	 * nearby now goes first. Answers whether anyone was asked for.
	 */
	async step({
		ourProfileId,
		nearby,
	}: {
		ourProfileId: number;
		nearby: ReadonlySet<number>;
	}): Promise<boolean> {
		const { into, stopped, list } = this.transfer;
		if (this.#busy || list === null || stopped !== null) return false;
		if (into !== ourProfileId || this.dayFull) return false;
		const next =
			this.waiting.find(({ id }) => nearby.has(id)) ??
			inOrder(list.people).find(({ id }) => !(id in this.transfer.done));
		if (next === undefined) return false;
		this.#busy = true;
		try {
			await this.#ask(next);
		} finally {
			this.#busy = false;
		}
		return true;
	}

	async #ask(person: MovedPerson): Promise<void> {
		let verdict: Verdict = "added";
		try {
			await this.#api.add(person.id);
		} catch (error) {
			console.error(error);
			verdict = judge(error);
		}
		if (verdict === "added" && (person.note || person.phone)) {
			try {
				await this.#api.addNote(person);
			} catch (error) {
				// He is a favorite now, and the note is still in the list.
				console.error(error);
			}
		}
		await this.#note(person, verdict);
	}

	async #note(person: MovedPerson, verdict: Verdict): Promise<void> {
		const day = this.#today();
		const { transfer } = this;
		const next = {
			...transfer,
			day,
			today: (transfer.day === day ? transfer.today : 0) + 1,
		};
		if (verdict === "offline") {
			return this.#save({ ...next, stopped: "offline" });
		}
		if (verdict === "refused") {
			this.#refusals += 1;
			return this.#save({
				...next,
				stopped:
					this.#refusals >= REFUSALS_IN_A_ROW
						? "refused"
						: next.stopped,
			});
		}
		this.#refusals = 0;
		const done = { ...next.done, [person.id]: verdict };
		const asked = Object.values(done).filter(
			(outcome) => outcome !== "already",
		).length;
		const tested = next.tested || asked >= TEST_SIZE;
		await this.#save({
			...next,
			done,
			tested,
			stopped: tested && !next.tested ? "tested" : next.stopped,
		});
	}

	#today(): string {
		return new Date(this.#now()).toDateString();
	}

	async #save(transfer: Transfer): Promise<void> {
		this.transfer = transfer;
		await this.#store.save(transfer);
	}
}
