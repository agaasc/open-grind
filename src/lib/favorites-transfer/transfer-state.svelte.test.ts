import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "#lib/api/api-error.ts";
import { PER_DAY, type Transfer, transferSchema } from "./model";
import { type FavoritesApi, FavoritesTransfer } from "./transfer-state.svelte";

const OLD = 1;
const NEW = 2;

function refusal(status: number, body = "") {
	return new ApiError({
		message: "refused",
		request: { method: "POST", path: "/" },
		response: { status, body },
	});
}

let favorites: Map<number, number[]>;
let signedIn = OLD;
let refuse: Map<number, Error>;
let notesPut: number[];
let saved: Transfer | null;
let clock: number;
let transfer: FavoritesTransfer;

const api: FavoritesApi = {
	list: (page) => {
		const ids = favorites.get(signedIn) ?? [];
		const start = page * 2;
		return Promise.resolve({
			people: ids
				.slice(start, start + 2)
				.map((id) => ({ id, name: `P${id}`, photo: null })),
			next: start + 2 < ids.length ? page + 1 : null,
		});
	},
	notes: () =>
		Promise.resolve([
			{ id: 13, note: "Tall", phone: "" },
			{ id: 14, note: "", phone: "123" },
			{ id: 99, note: "No favorite any more", phone: "" },
		]),
	add: (id) => {
		const error = refuse.get(id);
		if (error) return Promise.reject(error);
		favorites.get(signedIn)!.push(id);
		return Promise.resolve();
	},
	addNote: ({ id }) => {
		notesPut.push(id);
		return Promise.resolve();
	},
};

const open = () =>
	new FavoritesTransfer({
		api,
		store: {
			load: () => Promise.resolve(saved ?? transferSchema.parse({})),
			save: (next) => {
				saved = next;
				return Promise.resolve();
			},
		},
		now: () => clock,
		wait: () => Promise.resolve(),
	});

const step = (nearby: number[] = []) =>
	transfer.step({ ourProfileId: signedIn, nearby: new Set(nearby) });

async function moveOver() {
	await transfer.collect(OLD);
	signedIn = NEW;
	await transfer.start(NEW);
}

beforeEach(() => {
	vi.spyOn(console, "error").mockImplementation(() => undefined);
	favorites = new Map([
		[OLD, [11, 12, 13, 14, 15, 16, 17]],
		[NEW, [12]],
	]);
	signedIn = OLD;
	refuse = new Map();
	notesPut = [];
	saved = null;
	clock = new Date(2026, 11, 25, 12).getTime();
	transfer = open();
});

describe("moving favorites", () => {
	it("lists every page with the notes of favorites only", async () => {
		const { people, from } = await transfer.collect(OLD);
		expect(from).toBe(OLD);
		expect(people).toHaveLength(7);
		expect(people.find(({ id }) => id === 14)?.phone).toBe("123");
		expect(people.some(({ id }) => id === 99)).toBe(false);
	});

	it("begins with phones and notes, skips who is there, stops after five", async () => {
		await moveOver();
		expect(transfer.counts.already).toBe(1);
		while (await step());
		expect(favorites.get(NEW)).toEqual([12, 14, 13, 11, 15, 16]);
		expect(notesPut).toEqual([14, 13]);
		expect(transfer.transfer.stopped).toBe("tested");
		await transfer.start(NEW);
		while (await step());
		expect(favorites.get(NEW)).toContain(17);
		expect(transfer.left).toBe(0);
	});

	it("goes on after a restart, but never in another account", async () => {
		await moveOver();
		await step();
		transfer = open();
		await transfer.load();
		expect(transfer.counts.added).toBe(1);
		signedIn = OLD;
		expect(await step()).toBe(false);
		signedIn = NEW;
		expect(await step()).toBe(true);
	});

	it("waits for people out of reach until they are nearby", async () => {
		refuse.set(14, refusal(403));
		await moveOver();
		await step();
		expect(transfer.waiting.map(({ id }) => id)).toEqual([14]);
		refuse.clear();
		await step([14]);
		expect(favorites.get(NEW)).toEqual([12, 14]);
		expect(notesPut).toEqual([14]);
		expect(transfer.waiting).toEqual([]);
	});

	it("notes deleted profiles and goes on", async () => {
		refuse.set(14, refusal(404));
		await moveOver();
		await step();
		await step();
		expect(transfer.counts).toMatchObject({ failed: 1, added: 1 });
	});

	it("stops when Grindr refuses in a row", async () => {
		for (const id of [11, 13, 14, 15]) refuse.set(id, refusal(429));
		await moveOver();
		let asked = 0;
		while (await step()) asked += 1;
		expect(asked).toBe(3);
		expect(transfer.transfer.stopped).toBe("refused");
		expect(transfer.counts.failed).toBe(0);
	});

	it("adds no more than the daily number, and goes on the next day", async () => {
		favorites.set(
			OLD,
			Array.from({ length: 60 }, (_, index) => 100 + index),
		);
		await moveOver();
		while (await step());
		await transfer.start(NEW);
		while (await step());
		expect(transfer.counts.added).toBe(PER_DAY);
		expect(transfer.dayFull).toBe(true);
		clock += 24 * 60 * 60 * 1000;
		while (await step());
		expect(transfer.left).toBe(0);
	});
});
