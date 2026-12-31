import { beforeEach, describe, expect, it, vi } from "vitest";

import { albumExpirationSchema } from "#lib/model/messaging/albums.ts";
import type { ApiResponseMessage } from "#lib/model/messaging/messages.ts";
import {
	groupItems,
	readVaultItems,
	type VaultGroup,
	type VaultItem,
} from "./model";
import { albumLimit, keepableAlbum } from "./sources";
import type { VaultStore } from "./store";
import { VaultState } from "./vault-state.svelte";

const group: VaultGroup = {
	id: "received-7",
	source: "received",
	title: "Summer",
	profilePhotos: false,
	person: "Marco",
	profileId: 5,
};
const source = (origin: string) => ({
	origin,
	url: `https://example.invalid/${origin}`,
	video: false,
});

let written: VaultItem[];
let store: VaultStore;

beforeEach(() => {
	vi.spyOn(console, "error").mockImplementation(() => {});
	written = [];
	store = {
		state: vi.fn(),
		open: vi.fn(() => Promise.resolve([...written])),
		lock: vi.fn(() => Promise.resolve()),
		cover: vi.fn(),
		keep: vi.fn(() =>
			Promise.resolve({
				...{ type: "photo" as const, width: 3, height: 4 },
				size: 100,
			}),
		),
		write: vi.fn((item: VaultItem) => {
			written.push(item);
			return Promise.resolve();
		}),
		remove: vi.fn(() => Promise.resolve()),
		startOver: vi.fn(),
		letOut: vi.fn(),
		keepFile: vi.fn(),
		savePhoto: vi.fn(),
	};
});

const vault = (wait = () => Promise.resolve()) =>
	new VaultState({ store, wait });

describe("the photo vault", () => {
	it("files under him what an older version took for ours", async () => {
		const ours = { ...group, id: "chat-mine", profileId: null };
		const his = { ...group, id: "chat-5", person: "Marco" };
		const first = vault();
		await first.keep(ours, [source("m1"), source("m2"), source("mine")]);
		await first.keep(his, [source("m2")]);
		const doubled = written[1]!.id;
		store.write = vi.fn((item: VaultItem) => {
			written = written.map((one) => (one.id === item.id ? item : one));
			return Promise.resolve();
		});
		const state = new VaultState({
			store,
			senders: () => (id) =>
				id === "mine" ? null : { profileId: 5, name: "Marco" },
		});
		await state.unlock();
		await vi.waitFor(() => expect(state.items).toHaveLength(3));
		// The one he had already is there once, ours stays ours.
		expect(store.remove).toHaveBeenCalledExactlyOnceWith([doubled]);
		expect(
			state.items.map((item) => [item.origin, item.group.profileId]),
		).toEqual([
			["m1", 5],
			["mine", null],
			["m2", 5],
		]);
	});

	it("opens for saving, and saves nothing twice", async () => {
		const state = vault();
		const sources = [source("a"), source("b")];
		expect(await state.keep(group, sources)).toEqual({
			...{ saved: 2, failed: 0, bytes: 200 },
		});
		expect(store.open).toHaveBeenCalledOnce();
		expect(readVaultItems(written)).toHaveLength(2);
		expect(await state.keep(group, [...sources, source("c")])).toEqual({
			...{ saved: 1, failed: 0, bytes: 100 },
		});
		expect(state.groups.map(({ items }) => items.length)).toEqual([3]);
		expect(state.progress).toBeNull();
	});

	it("goes on after one that fails", async () => {
		vi.mocked(store.keep).mockRejectedValueOnce(new Error("gone"));
		expect(await vault().keep(group, [source("a"), source("b")])).toEqual({
			...{ saved: 1, failed: 1, bytes: 100 },
		});
	});

	it("stops once it is locked", async () => {
		const state: VaultState = vault(() => {
			state.lock();
			return Promise.resolve();
		});
		const sources = [source("a"), source("b"), source("c")];
		expect(await state.keep(group, sources)).toEqual({
			...{ saved: 1, failed: 2, bytes: 100 },
		});
		expect(state.items).toEqual([]);
	});

	it("finishes a save behind a locked screen, then forgets the key", async () => {
		const state: VaultState = vault(() => {
			state.lock({ finish: true });
			expect(store.lock).not.toHaveBeenCalled();
			return Promise.resolve();
		});
		expect(await state.keep(group, [source("a"), source("b")])).toEqual({
			...{ saved: 2, failed: 0, bytes: 200 },
		});
		expect(state.open).toBe(false);
		expect(state.items).toEqual([]);
		expect(store.lock).toHaveBeenCalledOnce();
	});

	it("saves nothing when Face ID says no", async () => {
		vi.mocked(store.open).mockRejectedValue(new Error("no"));
		await expect(vault().keep(group, [source("a")])).rejects.toThrow();
		expect(store.keep).not.toHaveBeenCalled();
	});

	it("shows the latest name of a group, and its items in order", () => {
		const item = (id: string, order: number, savedAt: number) => ({
			...{ kind: "photo" as const, id, media: [{ id }], order, savedAt },
			...{ updatedAt: savedAt, type: "photo" as const, size: 1 },
			...{ width: null, height: null, origin: id },
			group: { ...group, person: `at ${savedAt}` },
		});
		const [only] = groupItems([item("b", 1, 1), item("a", 0, 2)]);
		expect(only?.person).toBe("at 2");
		expect(only?.items.map(({ id }) => id)).toEqual(["a", "b"]);
	});
});

describe("keeping an album from a chat", () => {
	const peer = { profileId: 5, name: "Marco" };
	const in20Hours = Date.now() + 20 * 3_600_000;
	const album = (body = {}, type = "Album") =>
		({
			...{ type, senderId: 5, unsent: false, timestamp: Date.now() },
			body: {
				...{ albumId: 7, ownerProfileId: 5, isViewable: true },
				...{ expiresAt: null, viewableUntil: null },
				expirationType: "INDEFINITE",
				...body,
			},
		}) as unknown as ApiResponseMessage;

	it("offers it for one that is shared without a limit", () => {
		expect(keepableAlbum({ message: album(), peer })).toEqual({
			...{ albumId: 7, ownerProfileId: 5, person: "Marco" },
		});
	});

	it("goes by what he chose when Grindr sends dates with it", () => {
		const dates = { expiresAt: 5, viewableUntil: 9 };
		expect(keepableAlbum({ message: album(dates), peer })).not.toBeNull();
		const once = album({ ...dates, expirationType: "ONCE" });
		expect(keepableAlbum({ message: once, peer })).toBeNull();
	});

	it("takes a date for a limit only when he could have chosen it", () => {
		const HOUR = 3_600_000;
		const shared = 1_000 * HOUR;
		const limit = ({ until, now }: { until: number; now: number }) =>
			albumLimit(
				{
					...{ type: "Album", timestamp: shared },
					body: { expiresAt: null, viewableUntil: shared + until },
				} as unknown as Parameters<typeof albumLimit>[0],
				shared + now,
			);
		expect(limit({ until: 24 * HOUR, now: HOUR })).toBe("DATE");
		expect(limit({ until: HOUR / 6, now: 0 })).toBe("DATE");
		expect(limit({ until: 48 * HOUR, now: HOUR })).toBe("INDEFINITE");
		expect(limit({ until: 24 * HOUR, now: 30 * HOUR })).toBe("INDEFINITE");
	});

	it("is not misled by a date that moves along with the clock", () => {
		const MINUTE = 60_000;
		const shared = 1_000_000 * MINUTE;
		const limit = (now: number, until = now + 10) =>
			albumLimit(
				{
					...{ type: "Album", timestamp: shared },
					body: {
						expiresAt: null,
						viewableUntil: shared + until * MINUTE,
					},
				} as unknown as Parameters<typeof albumLimit>[0],
				shared + now * MINUTE,
			);
		expect(limit(250)).toBe("INDEFINITE");
		expect(limit(266)).toBe("INDEFINITE");
		// Looked at a while after the chat was loaded.
		expect(limit(265, 260)).toBe("INDEFINITE");
		// These could be what he chose.
		expect([limit(0), limit(50), limit(5, 10)]).toEqual([
			...["DATE", "DATE", "DATE"],
		]);
		expect(limit(24 * 60 - 10)).toBe("DATE");
		expect(limit(60, 600)).toBe("DATE");
	});

	it("understands the limit as a number too", () => {
		const read = (expirationType: unknown) =>
			albumExpirationSchema.parse({ expiresAt: null, expirationType })
				.expirationType;
		expect([0, 1, 4].map(read)).toEqual(["INDEFINITE", "ONCE", "ONE_DAY"]);
		expect(read("ONE_HOUR")).toBe("ONE_HOUR");
		expect(read(9)).toBeNull();
	});

	it.each([
		["to be seen once", album({ expirationType: "ONCE" })],
		["for a day", album({ expirationType: "ONE_DAY" })],
		["until a time", album({ expirationType: null, expiresAt: in20Hours })],
		[
			"until a time far away, but named as expiring",
			album(
				{ expirationType: null, expiresAt: in20Hours * 2 },
				"ExpiringAlbumV2",
			),
		],
		[
			"with an unknown limit",
			album({ expirationType: null }, "ExpiringAlbumV2"),
		],
		["no longer", album({ isViewable: false })],
		["by us", { ...album(), senderId: 1 } as ApiResponseMessage],
	])("does not offer it when shared %s", (_, message) => {
		expect(keepableAlbum({ message, peer })).toBeNull();
	});
});
