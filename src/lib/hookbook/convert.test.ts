import { describe, expect, it } from "vitest";

import { defaultSettings } from "#lib/private-history/model.ts";
import { convert, linksByPhone, settingsWith } from "./convert";
import type { Hookbook } from "./model";

const partner = (id: string, change = {}) => ({
	...{ id, name: id, phone: "", address: "", note: "" },
	...{ archived: false, addedAt: 50, assets: [] as string[] },
	...change,
});
const activity = (id: string, at: number, partners: string[], change = {}) => ({
	...{ id, at, partners, unknownPartners: 0, protection: "none" as const },
	...{ stars: 4, tags: ["kiss"], place: "My Place", address: "", note: "" },
	...change,
});
const hookbook: Hookbook = {
	partners: [
		partner("alex", {
			phone: "+30 690 123 4567",
			assets: ["Avatars/A-1", "Media/b2"],
		}),
		partner("bo", { phone: "0690 765-4321" }),
		partner("nobody"),
	],
	activities: [
		activity("two", 900, ["alex", "bo"], { place: "Boat" }),
		activity("one", 300, ["alex"], { tags: ["Kiss", "Tickling"] }),
	],
	tagGroups: [
		{ name: "Intimacy", tags: ["Kiss", "Tickling"] },
		{ name: "Mine", tags: ["Juggling"] },
	],
	missingMedia: 0,
};
const settings = settingsWith(defaultSettings(), hookbook);
const converted = (links = new Map<string, number>()) =>
	convert({ hookbook, settings, links, now: 5000 });

describe("the import from Hookbook", () => {
	it("adds only tags and places he does not have", () => {
		const intimacy = settings.tagGroups.find(
			({ name }) => name === "Intimacy",
		)!;
		expect(intimacy.tags.filter((tag) => tag === "Kiss")).toHaveLength(1);
		expect(intimacy.tags).toContain("Tickling");
		expect(settings.tagGroups.at(-1)).toEqual({
			name: "Mine",
			tags: ["Juggling"],
		});
		expect(settings.places).toContain("Boat");
		expect(settings.places).not.toContain("My Place");
	});

	it("keeps meetings with everyone, and what was done under together", () => {
		const { people, meetings } = converted();
		expect(meetings[0]).toMatchObject({
			at: 900,
			people: ["hb-alex", "hb-bo"],
			place: "Boat",
			did: { me: [], him: [], both: ["Kiss"] },
		});
		expect(meetings[1]).toMatchObject({ place: "My place", stars: 4 });
		expect(people[0]).toMatchObject({ status: "met", statusAt: 300 });
		expect(people[2]).toMatchObject({ status: null, profileId: null });
	});

	it("gives everything the same id each time", () => {
		expect(converted()).toEqual(converted());
		expect(converted().media).toEqual([
			{ personId: "hb-alex", mediaId: "hb-a-1", asset: "Avatars/A-1" },
			{ personId: "hb-alex", mediaId: "hb-b2", asset: "Media/b2" },
		]);
	});

	it("links by phone only when it can be one person", () => {
		const links = linksByPhone(hookbook, [
			{ id: 7, phone: "00306901234567" },
			{ id: 8, phone: "06907654321" },
			{ id: 9, phone: "6907654321" },
			{ id: 10, phone: "" },
		]);
		expect([...links]).toEqual([["alex", 7]]);
		expect(converted(links).people[0]!.profileId).toBe(7);
	});
});
