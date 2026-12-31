import { beforeEach, describe, expect, it, vi } from "vitest";

import type { PickedMedia } from "#lib/platform/media-picker.ts";

import {
	averageStars,
	defaultSettings,
	meetingSchema,
	planSchema,
	type PrivateRecord,
	readPrivateRecords,
	recordKey,
} from "./model";
import {
	type MeetingDraft,
	type Noted,
	type PlanDraft,
	PrivateHistoryState,
} from "./private-history-state.svelte";
import {
	type KeyProtection,
	PrivateHistoryError,
	type PrivateHistoryErrorKind,
	type PrivateHistoryStore,
} from "./store";

const theo = { profileId: 7, name: "Theo", photo: "abc" };

const draft: MeetingDraft = {
	at: 1000,
	people: [],
	unknownPeople: 0,
	what: ["sex"],
	protection: "condom",
	stars: 4,
	did: ["I topped", "Oral", "Kiss"],
	place: "Hotel",
	address: "",
	note: "",
};

const picked: PickedMedia = {
	source: "staged",
	id: "1",
	key: "1",
	mimeType: null,
};

class FakeStore implements PrivateHistoryStore {
	saved = new Map<string, string>();
	isSetUp = false;
	locked = true;
	refuse: PrivateHistoryErrorKind | null = null;
	protection: KeyProtection | null = null;
	#gate(needsKey = false) {
		if (this.refuse) throw new PrivateHistoryError(this.refuse);
		if (needsKey && this.locked) throw new PrivateHistoryError("locked");
	}
	#records() {
		return readPrivateRecords(
			[...this.saved.values()].map((text) => JSON.parse(text) as unknown),
		);
	}
	state = () => Promise.resolve({ available: true, setUp: this.isSetUp });
	setUp = async (protection: KeyProtection) => {
		this.#gate();
		this.protection = protection;
		this.isSetUp = true;
		this.locked = false;
		return Promise.resolve("CODE");
	};
	unlock = async () => {
		this.#gate();
		this.locked = false;
		return Promise.resolve(this.#records());
	};
	staying = false;
	reopen = async () => {
		if (!this.staying) return Promise.resolve(null);
		this.locked = false;
		return Promise.resolve(this.#records());
	};
	stay = async (on: boolean) => {
		this.staying = on;
		return Promise.resolve();
	};
	reload = async () => {
		this.#gate(true);
		return Promise.resolve(this.#records());
	};
	recover = async ({ code }: { code: string }) => {
		if (code !== "CODE") throw new PrivateHistoryError("wrongCode");
		this.refuse = null;
		return this.unlock();
	};
	lock = async () => {
		this.locked = true;
		return Promise.resolve();
	};
	confirm = async () => Promise.resolve(this.#gate(true));
	code = async () => {
		this.#gate(true);
		return Promise.resolve("CODE");
	};
	protect = async (protection: KeyProtection) => {
		this.#gate(true);
		this.protection = protection;
		return Promise.resolve();
	};
	write = async (record: PrivateRecord) => {
		await Promise.resolve();
		this.#gate(true);
		this.saved.set(recordKey(record), JSON.stringify(record));
	};
	remove = async (record: PrivateRecord) => {
		this.#gate(true);
		this.saved.delete(recordKey(record));
		return Promise.resolve();
	};
	media = new Set<string>();
	addMedia = async ({ id }: { id: string }) => {
		await Promise.resolve();
		this.#gate(true);
		this.media.add(id);
		return { type: "photo" as const, width: 3, height: 4 };
	};
	removeMedia = async (id: string) => {
		this.#gate(true);
		this.media.delete(id);
		return Promise.resolve();
	};
	erase = async () => {
		this.#gate(true);
		this.saved.clear();
		this.isSetUp = false;
		this.locked = true;
		return Promise.resolve();
	};
	cover = () => Promise.resolve();
}

let store: FakeStore;
let history: PrivateHistoryState;
let clock = 0;

beforeEach(async () => {
	store = new FakeStore();
	clock = 100;
	history = new PrivateHistoryState({ store, now: () => clock });
	await history.check();
});

/** Adds a meeting with Theo, as his profile does. */
async function meet(
	change: Partial<MeetingDraft> = {},
	id: string | null = null,
) {
	const person = await history.addProfile(theo);
	await history.saveMeeting({
		id,
		draft: { ...draft, people: [person], ...change },
	});
}

const stepOf7 = () => history.person(7)?.step ?? null;

const plannedWith = (id: string): PlanDraft => {
	const {
		kind,
		v,
		id: _id,
		createdAt,
		updatedAt,
		...draft
	} = planSchema.parse({
		...{ kind: "plan", id: "p", people: [id] },
		...{ createdAt: 1, updatedAt: 1 },
	});
	void [kind, v, _id, createdAt, updatedAt];
	return draft;
};

const settled = () => new Promise((resolve) => setTimeout(resolve, 5));

const meetingWith = (id: string) =>
	meetingSchema.parse({
		...{ kind: "meeting", id: "m9", at: 5, people: [id] },
		...{ createdAt: 5, updatedAt: 5 },
	});

describe("hiding", () => {
	it("starts new, opens after set-up, and stays hidden after a restart", async () => {
		expect(history.phase).toBe("new");
		expect(await history.setUp()).toBe("CODE");
		expect(history.open).toBe(true);

		const restarted = new PrivateHistoryState({ store });
		await restarted.check();
		expect(restarted.phase).toBe("hidden");
	});

	it("shows itself at every start, until it is turned off", async () => {
		const memory = { on: false };
		const start = () => new PrivateHistoryState({ store, memory });
		const first = start();
		await first.showAgain();
		expect(first.phase).toBe("checking");
		await first.check();
		await first.setUp();
		expect(memory.on).toBe(true);

		const next = start();
		const unlock = vi.spyOn(store, "unlock");
		await next.showAgain();
		expect([next.open, store.staying]).toEqual([true, true]);
		expect(unlock).not.toHaveBeenCalled();
		// Signing out hides it, which is not turning it off.
		next.hide();
		expect(memory.on).toBe(true);

		await next.show();
		next.turnOff();
		await settled();
		expect([next.phase, memory.on]).toEqual(["hidden", false]);
		expect(store.staying).toBe(false);
		const off = start();
		await off.showAgain();
		expect(off.phase).toBe("checking");
		await off.check();
		unlock.mockClear();
		await off.show();
		expect(unlock).toHaveBeenCalledTimes(1);
		await settled();
		expect([memory.on, store.staying]).toEqual([true, true]);
	});

	it("asks once after a version that always asked", async () => {
		await history.setUp();
		await settled();
		store.staying = false;
		const memory = { on: true };
		const next = new PrivateHistoryState({ store, memory });
		await next.showAgain();
		await settled();
		expect([next.open, store.staying]).toEqual([true, true]);
	});

	it("turns off when the app is closed, with enhanced security", async () => {
		const memory = { on: false };
		const start = () => new PrivateHistoryState({ store, memory });
		const first = start();
		await first.setUp();
		await first.updateSettings({ enhancedSecurity: true });
		await settled();
		// Still there until the app is closed.
		expect([first.open, memory.on, store.staying]).toEqual([
			...[true, false, false],
		]);
		const next = start();
		await next.showAgain();
		expect(next.open).toBe(false);
		await next.check();
		await next.show();
		await settled();
		expect([next.open, memory.on]).toEqual([true, false]);
		await next.updateSettings({ enhancedSecurity: false });
		await settled();
		expect([memory.on, store.staying]).toEqual([true, true]);
	});

	it("asks at the start as well, when it asks on coming back", async () => {
		const memory = { on: false };
		const start = () => new PrivateHistoryState({ store, memory });
		await start().setUp();
		const first = start();
		await first.showAgain();
		await first.updateSettings({ confirmOnReturn: true });
		await settled();
		const next = start();
		const confirm = vi
			.spyOn(store, "confirm")
			.mockRejectedValue(new Error("no"));
		await next.showAgain();
		expect(confirm).toHaveBeenCalledTimes(1);
		// It is hidden for now, and not turned off.
		expect([next.open, memory.on]).toEqual([false, true]);
		await next.showAgain();
		expect(confirm).toHaveBeenCalledTimes(1);
		confirm.mockResolvedValue();
		next.mayAskAgain();
		await next.showAgain();
		expect([next.open, next.covered]).toEqual([true, false]);
	});

	it("shows although the sync looks at the same moment", async () => {
		await history.setUp();
		await settled();
		const next = new PrivateHistoryState({ store, memory: { on: true } });
		await Promise.all([next.showAgain(), next.renew({ changed: true })]);
		expect(next.open).toBe(true);
		const other = new PrivateHistoryState({ store, memory: { on: true } });
		await Promise.all([other.renew({ changed: true }), other.showAgain()]);
		expect(other.open).toBe(true);
	});

	it("tries again after the phone was locked", async () => {
		await history.setUp();
		await settled();
		const next = new PrivateHistoryState({ store, memory: { on: true } });
		const reopen = vi
			.spyOn(store, "reopen")
			.mockRejectedValueOnce(new Error("locked"));
		await expect(next.showAgain()).rejects.toThrow("locked");
		expect(next.open).toBe(false);
		await next.showAgain();
		expect([next.open, reopen.mock.calls.length]).toEqual([true, 2]);
	});

	it("shows nothing while hidden and everything again after Face ID", async () => {
		await history.setUp();
		await history.note({
			profile: theo,
			details: { relation: "dating" },
		});
		await meet();

		history.hide();
		expect(history.markOf(7)).toBeNull();
		expect(history.person(7)).toBeNull();
		expect(history.meetingCount).toBe(0);
		await settled();
		expect(store.locked).toBe(true);

		await history.show();
		expect(history.person(7)?.relation).toBe("dating");
		expect(history.meetingsWith(history.person(7)!.id)).toHaveLength(1);
	});

	it("finishes saving what was under way when it is hidden", async () => {
		await history.setUp();
		const saving = history.note({
			profile: theo,
			details: { step: "like" },
		});
		history.hide();
		await saving;
		await settled();
		expect(stepOf7()).toBeNull();
		expect(store.locked).toBe(true);
		await history.show();
		expect(stepOf7()).toBe("like");
	});

	it("stays hidden when Face ID is cancelled", async () => {
		await history.setUp();
		history.hide();
		await settled();
		store.refuse = "cancelled";
		await expect(history.show()).rejects.toThrow();
		expect(history.phase).toBe("hidden");
	});

	it("asks for the recovery code once the key is lost", async () => {
		await history.setUp();
		await history.note({
			profile: theo,
			details: { step: "like" },
		});
		history.hide();
		await settled();
		store.refuse = "keyLost";
		await expect(history.show()).rejects.toThrow();
		expect(history.phase).toBe("keyLost");
		await expect(history.recover("NOPE")).rejects.toThrow();
		expect(history.phase).toBe("keyLost");
		await history.recover("CODE");
		expect(stepOf7()).toBe("like");
	});

	it("erases everything", async () => {
		await history.setUp();
		await history.note({
			profile: theo,
			details: { step: "like" },
		});
		await history.erase();
		expect(history.phase).toBe("new");
		expect(store.saved.size).toBe(0);
	});
});

describe("coming back to the app", () => {
	it("does nothing unless it is asked for", async () => {
		await history.setUp();
		history.leave();
		expect(history.covered).toBe(false);
	});

	it("uncovers after Face ID", async () => {
		await history.setUp();
		await history.updateSettings({ confirmOnReturn: true });
		history.leave();
		expect(history.covered).toBe(true);
		await history.comeBack();
		expect(history.covered).toBe(false);
		expect(history.open).toBe(true);
	});

	it("asks for one Face ID, however often the button is tapped", async () => {
		await history.setUp();
		await history.updateSettings({ confirmOnReturn: true });
		history.leave();
		let recognised = () => {};
		const confirm = vi
			.spyOn(store, "confirm")
			.mockImplementation(
				() => new Promise((resolve) => (recognised = resolve)),
			);
		const asked = [
			history.comeBack(),
			history.comeBack(),
			history.comeBack(),
		];
		recognised();
		await Promise.all(asked);
		expect(confirm).toHaveBeenCalledTimes(1);
		expect([history.open, history.covered]).toEqual([true, false]);
		// The next return asks again.
		history.leave();
		const again = history.comeBack();
		recognised();
		await again;
		expect(confirm).toHaveBeenCalledTimes(2);
	});

	it("hides the history from anyone else", async () => {
		await history.setUp();
		await history.updateSettings({ confirmOnReturn: true });
		history.leave();
		store.refuse = "cancelled";
		await history.comeBack();
		expect(history.covered).toBe(false);
		expect(history.phase).toBe("hidden");
	});
});

describe("what is noted, and meetings", () => {
	const note = (details: Noted) => history.note({ profile: theo, details });

	it("keeps the meetings through everything he notes", async () => {
		await history.setUp();
		await meet();
		expect(history.markOf(7)).toBe("met");
		const { id } = history.person(7)!;
		for (const [details, mark] of [
			[{ verdict: "again" }, "again"],
			[{ verdict: "never" }, "never"],
			[{ verdict: null }, "met"],
			[{ no: { by: "me" } }, "met"],
			[{ relation: "dating" }, "met"],
		] as const) {
			await note(details);
			expect(history.markOf(7)).toBe(mark);
			expect(history.meetingsWith(id)).toHaveLength(1);
		}
	});

	it("knows a date, sex, both and a hi, which is not to have met", async () => {
		await history.setUp();
		await history.sayHi(theo);
		await history.sayHi(theo);
		const { id } = history.person(7)!;
		const [hi, ...others] = history.meetingsWith(id);
		expect(others).toEqual([]);
		expect(hi).toMatchObject({ what: ["hi"], protection: null, stars: 0 });
		expect([history.markOf(7), history.factsOf(7).met]).toEqual([
			...[null, false],
		]);
		const save = (what: MeetingDraft["what"]) =>
			history.saveMeeting({
				id: hi!.id,
				draft: { ...draft, people: [id], what },
			});
		await save(["date"]);
		expect(history.meetingsWith(id)[0]).toMatchObject({
			...{ protection: null, stars: 4, did: draft.did },
		});
		await save(["date", "sex"]);
		expect(history.meetingsWith(id)[0]?.protection).toBe("condom");
		expect(history.markOf(7)).toBe("met");
	});

	it("shows one mark, a plan before anything else", async () => {
		await history.setUp();
		expect(history.markOf(7)).toBeNull();
		await note({ relation: "friend", step: "both" });
		expect(history.markOf(7)).toBeNull();
		await note({ verdict: "never" });
		const plan = await history.savePlan({
			id: null,
			draft: { ...plannedWith(history.person(7)!.id), agreed: ["Kiss"] },
		});
		expect(history.markOf(7)).toBe("planned");
		await history.savePlan({
			id: plan,
			draft: { ...history.planById(plan)!, outcome: "noShow" },
		});
		expect(history.markOf(7)).toBe("never");
		await history.removePlan(history.planById(plan)!);
		expect(history.plans).toEqual([]);
	});

	it("is no longer someone to meet after a meet", async () => {
		await history.setUp();
		await note({ step: "both" });
		await meet();
		expect(stepOf7()).toBeNull();
		// Someone he met can be someone to meet again.
		await note({ step: "talking" });
		const [meeting] = history.meetingsWith(history.person(7)!.id);
		await meet({ stars: 1 }, meeting!.id);
		expect(stepOf7()).toBe("talking");
	});

	it("takes a no back once he wants to meet him, and not before", async () => {
		await history.setUp();
		await note({ step: "like" });
		await note({ no: { by: "him" } });
		clock = 200;
		await note({ no: { by: "him", reason: "ghosted" }, note: "Twice" });
		expect(history.person(7)).toMatchObject({
			...{ step: "like", note: "Twice", updatedAt: 200 },
			no: { by: "him", reason: "ghosted", at: 100 },
		});
		await note({ verdict: "maybe" });
		expect(history.person(7)?.no?.by).toBe("him");
		await note({ step: "both" });
		expect(history.person(7)?.no).toBeNull();
		await note({ no: { by: "me" } });
		await history.savePlan({
			id: null,
			draft: plannedWith(history.person(7)!.id),
		});
		expect(history.person(7)?.no).toBeNull();
	});

	it("lists meetings newest first, and edits and removes them", async () => {
		await history.setUp();
		await meet();
		await meet({ at: 2000 });
		const { id } = history.person(7)!;
		const [newest, oldest] = history.meetingsWith(id);
		expect([newest!.at, oldest!.at]).toEqual([2000, 1000]);

		await meet({ at: 3000 }, oldest!.id);
		expect(history.meetingsWith(id).map(({ at }) => at)).toEqual([
			3000, 2000,
		]);
		await history.removeMeeting(newest!);
		expect(history.meetingsWith(id)).toHaveLength(1);
		expect(store.saved.size).toBe(3);
	});

	it("shows a group meeting with everyone who was there", async () => {
		await history.setUp();
		const theoId = await history.addProfile(theo);
		const danId = await history.addPerson("Dan");
		await meet({ people: [theoId, danId], unknownPeople: 2 });
		expect(history.markOf(7)).toBe("met");
		expect(history.markOfPerson(history.personById(danId)!)).toBe("met");
		expect(history.meetingsWith(theoId)).toEqual(
			history.meetingsWith(danId),
		);
	});

	it("keeps a group meeting when one of them is deleted", async () => {
		await history.setUp();
		const theoId = await history.addProfile(theo);
		const danId = await history.addPerson("Dan");
		await meet({ people: [theoId, danId] });
		await meet({ people: [danId] });
		await history.removePerson(history.personById(danId)!);
		expect(history.personCount).toBe(1);
		expect(history.meetings).toHaveLength(1);
		expect(history.meetings[0]!.people).toEqual([theoId]);
		history.hide();
		await settled();
		await history.show();
		expect(history.meetings).toHaveLength(1);
	});

	it("adds photos to someone and deletes them with him", async () => {
		await history.setUp();
		const personId = await history.addPerson("Dan");
		await history.addMedia({ personId, media: picked });
		await history.addMedia({ personId, media: picked });
		const [first, second] = history.personById(personId)!.media;
		expect(first).toMatchObject({ type: "photo", width: 3, height: 4 });
		await history.removeMedia({ personId, mediaId: first!.id });
		expect(history.personById(personId)!.media).toEqual([second]);
		expect([...store.media]).toEqual([second!.id]);
		await history.removePerson(history.personById(personId)!);
		expect(store.media.size).toBe(0);
	});

	it("keeps a photo that shows with someone else, and gives it to him", async () => {
		await history.setUp();
		const dan = await history.addPerson("Dan");
		const leo = await history.addPerson("Leo");
		const both = await history.addMedia({ personId: dan, media: picked });
		await history.addMedia({ personId: dan, media: picked });
		await history.removePerson(history.personById(dan)!, (id) =>
			id === both ? leo : null,
		);
		expect(history.personById(leo)!.media.map(({ id }) => id)).toEqual([
			both,
		]);
		expect([...store.media]).toEqual([both]);
	});

	it("forgets a profile picture deleted from the album", async () => {
		await history.setUp();
		const personId = await history.addPerson("Dan");
		await history.addMedia({ personId, media: picked });
		const picture = await history.addMedia({ personId, media: picked });
		await history.updatePerson({ id: personId, details: { picture } });
		const other = history.personById(personId)!.media[0]!.id;
		await history.removeMedia({ personId, mediaId: other });
		expect(history.personById(personId)!.picture).toBe(picture);
		await history.removeMedia({ personId, mediaId: picture });
		expect(history.personById(personId)!.picture).toBeNull();
	});

	it("keeps no photo of someone deleted while it was copied", async () => {
		await history.setUp();
		const personId = await history.addPerson("Dan");
		const removed = history.removePerson(history.personById(personId)!);
		await history.addMedia({ personId, media: picked });
		await removed;
		expect(store.media.size).toBe(0);
	});

	it("gives a profile to someone in the journal, with all of both", async () => {
		await history.setUp();
		await note({ step: "both", note: "Tall" });
		clock = 200;
		const marco = await history.addPerson("Marco");
		await history.updatePerson({ id: marco, details: { phone: "1" } });
		await history.addRecords({
			people: [],
			meetings: [meetingWith(marco)],
		});
		await history.linkFromProfile({ personId: marco, profile: theo });
		expect(history.personCount).toBe(1);
		const person = history.person(7)!;
		expect(person).toMatchObject({
			...{ phone: "1", note: "Tall", step: "both", archived: false },
		});
		expect(history.meetingsWith(person.id)).toHaveLength(1);
	});

	it("keeps what someone is into, until it is hidden", async () => {
		await history.setUp();
		await history.setTastes({
			profile: theo,
			tastes: { Feet: "dislikes", Toys: "likes" },
		});
		expect(history.person(7)).toMatchObject({ name: "Theo", step: null });
		await history.setTastes({ profile: theo, tastes: { Feet: "likes" } });
		expect(history.personCount).toBe(1);
		expect(history.person(7)?.tastes).toEqual({ Feet: "likes" });
		history.hide();
		expect(history.person(7)).toBeNull();
	});

	it("joins the same person added on two devices", async () => {
		await history.setUp();
		await meet();
		const id = history.person(7)!.id;
		const other = {
			...history.person(7)!,
			...{ id: "zz", note: "Other phone", stepAt: 500 },
			...{ createdAt: 900, step: "both" },
		};
		const meeting = {
			...history.meetings[0]!,
			...{ id: "m2", people: ["zz"], at: 9000 },
		};
		store.saved.set("person:zz", JSON.stringify(other));
		store.saved.set("meeting:m2", JSON.stringify(meeting));
		await history.renew({ changed: true });
		expect(history.personCount).toBe(1);
		expect(history.person(7)).toMatchObject({
			id,
			note: "Other phone",
			step: "both",
		});
		expect(history.meetingsWith(id)).toHaveLength(2);
		expect(store.saved.has("person:zz")).toBe(false);
	});

	it("keeps a name he typed when the profile name changes", async () => {
		await history.setUp();
		const id = await history.addProfile(theo);
		await history.updatePerson({
			id,
			details: { name: "Theo from the gym", phone: "123" },
		});
		await history.note({
			profile: { ...theo, name: "🍆" },
			details: { step: "like" },
		});
		expect(history.personById(id)).toMatchObject({
			name: "Theo from the gym",
			phone: "123",
			step: "like",
		});
	});

	it("stores the key again when its protection changes", async () => {
		await history.setUp();
		expect(store.protection).toEqual({
			passcode: true,
			currentBiometricsOnly: true,
		});
		await history.updateSettings({ allowPasscode: false });
		expect(store.protection?.passcode).toBe(false);
	});
});

describe("without the marks", () => {
	it("is open for the tab alone, until Face ID brings them back", async () => {
		const memory = { on: false };
		const start = () => new PrivateHistoryState({ store, memory });
		const first = start();
		await first.setUp();
		await first.note({ profile: theo, details: { verdict: "again" } });
		first.turnOff();
		await settled();
		await first.show({ marks: false });
		await settled();
		expect([first.loaded, first.open, memory.on]).toEqual([
			...[true, false, false],
		]);
		expect(first.markOf(7)).toBeNull();
		expect(first.markOfPerson(first.person(7)!)).toBe("again");
		await first.renew({ changed: true });
		expect(first.open).toBe(false);
		const confirm = vi.spyOn(store, "confirm");
		confirm.mockRejectedValueOnce(new Error("no"));
		await expect(first.show()).rejects.toThrow("no");
		expect(first.open).toBe(false);
		await first.show();
		expect([first.open, first.markOf(7)]).toEqual([true, "again"]);
		await settled();
		expect(memory.on).toBe(true);
	});
});

describe("records of an earlier version", () => {
	const old = (fields: object) =>
		JSON.stringify({ createdAt: 1, updatedAt: 50, ...fields });

	async function opened() {
		await history.setUp();
		history.hide();
		await settled();
		store.saved.set(
			"person:a",
			old({
				...{ kind: "person", id: "a", profileId: 7, name: "Theo" },
				...{ status: "prospective", statusAt: 40 },
			}),
		);
		store.saved.set(
			"person:b",
			old({
				...{ kind: "person", id: "b", profileId: 8, name: "Marco" },
				...{ status: "prospective", statusAt: 40 },
			}),
		);
		await history.show();
	}

	it("are backed up first and then written once", async () => {
		await opened();
		expect(history.outdated).toBe(true);
		const before = store.saved.get("person:a");
		const backup = vi.fn(() => {
			expect(store.saved.get("person:a")).toBe(before);
			return Promise.resolve();
		});
		await history.finishUpgrade({
			backup,
			bothWrote: (profileId) => profileId === 7,
		});
		expect(backup).toHaveBeenCalledTimes(1);
		expect(history.outdated).toBe(false);
		expect(JSON.parse(store.saved.get("person:a")!)).toMatchObject({
			...{ v: 2, step: "talking", updatedAt: 51 },
			before: { status: "prospective" },
		});
		expect(history.person(8)?.step).toBe("like");
		await history.finishUpgrade({ backup, bothWrote: () => false });
		expect(backup).toHaveBeenCalledTimes(1);
	});

	it("stay as they are while there is no backup", async () => {
		await opened();
		const before = store.saved.get("person:a");
		await expect(
			history.finishUpgrade({
				backup: () => Promise.reject(new Error("full")),
				bothWrote: () => false,
			}),
		).rejects.toThrow("full");
		expect(store.saved.get("person:a")).toBe(before);
		expect([history.outdated, history.person(7)?.step]).toEqual([
			...[true, "like"],
		]);
	});
});

describe("records", () => {
	it("averages only what is rated", () => {
		const meeting = (stars: number) =>
			({ ...draft, stars }) as unknown as Parameters<
				typeof averageStars
			>[0][number];
		expect(averageStars([])).toBeNull();
		expect(averageStars([meeting(0)])).toBeNull();
		expect(averageStars([meeting(5), meeting(0), meeting(4)])).toBe(4.5);
	});

	it("reads what it can and fills in newer settings", () => {
		const read = readPrivateRecords([
			{ kind: "nonsense" },
			{ kind: "settings", shakeToHide: false },
		]);
		expect(read.people).toEqual([]);
		expect(read.settings).toEqual({
			...defaultSettings(),
			shakeToHide: false,
		});
	});
});

describe("someone who is blocked", () => {
	const profileOf = (profileId: number) => ({
		...{ profileId, name: `N${profileId}`, photo: null },
	});
	async function opened() {
		const store = new FakeStore();
		const state = new PrivateHistoryState({ store });
		await state.setUp();
		return { store, state };
	}

	it("is marked, whatever he was, and his meetings stay", async () => {
		const { state } = await opened();
		await state.note({ profile: theo, details: { step: "both" } });
		const { id } = state.person(7)!;
		await state.saveMeeting({
			id: null,
			draft: { ...draft, people: [id] },
		});
		await state.noteBlocked(theo);
		expect(state.person(7)?.no?.by).toBe("me");
		expect(state.meetingsWith(id)).toHaveLength(1);
		await state.note({
			profile: theo,
			details: { no: { by: "him", reason: "ghosted" } },
		});
		await state.noteBlocked(theo);
		expect(state.person(7)?.no).toMatchObject({
			...{ by: "him", reason: "ghosted" },
		});
	});

	it("is found later when it was hidden, but not from before", async () => {
		const { store, state } = await opened();
		const look = (of: PrivateHistoryState, blocked: number[]) =>
			of.lookAtBlocks({ account: 1, blocked, profileOf });
		await look(state, [3, 4]);
		expect(state.people).toEqual([]);
		state.hide();
		await look(state, [3, 4, 7]);
		expect(state.people).toEqual([]);

		const later = new PrivateHistoryState({ store });
		await later.show();
		await look(later, [3, 4, 7]);
		expect(later.people).toMatchObject([{ name: "N7", no: { by: "me" } }]);
		// What he chooses afterwards counts.
		await later.note({
			profile: profileOf(7),
			details: { step: "like" },
		});
		await look(later, [3, 4, 7]);
		expect(later.person(7)?.no).toBeNull();
		// Another account has a list of its own.
		await later.lookAtBlocks({ account: 2, blocked: [9], profileOf });
		expect(later.person(9)).toBeNull();
		await look(later, [4]);
		await look(later, [4, 7]);
		expect(later.person(7)?.no?.by).toBe("me");
	});
});
