import { expect, it } from "vitest";

import { mergeTogether, showWith, togetherSchema } from "./model";

const none = togetherSchema.parse({});
const show = (id: string, on: boolean, now: number, from = none) =>
	showWith({ together: from, media: "photo", id, on, owner: "marco", now });

it("shows one photo with several, and takes it away from its own", () => {
	const both = show("leo", true, 1);
	expect(both.shown.photo).toEqual({ with: ["leo"], without: [], at: 1 });
	const only = show("marco", false, 2, both);
	expect(only.shown.photo).toMatchObject({
		...{ with: ["leo"], without: ["marco"] },
	});
	expect(show("marco", true, 3, only).shown.photo).toMatchObject({
		...{ with: ["leo"], without: [] },
	});
	expect(show("leo", false, 3, both).shown.photo?.with).toEqual([]);
});

it("takes the later word of two devices, photo by photo", () => {
	const early = show("leo", true, 1);
	const late = show("leo", false, 5, early);
	for (const merged of [
		mergeTogether(early, late),
		mergeTogether(late, early),
	])
		expect(merged.shown.photo?.with).toEqual([]);
	const off = { ...none, reminders: { byMyMeets: false, at: 3 } };
	expect(mergeTogether(none, off).reminders.byMyMeets).toBe(false);
	expect(mergeTogether(off, none).reminders.byMyMeets).toBe(false);
});
