import { beforeEach, expect, it, vi } from "vitest";

import type { Moods } from "./model";
import { SealedMoods } from "./sealed";

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({ invoke }));

let file: string | null;
let locked: boolean;

const moods = (name: string): Moods => ({
	"1": [
		{
			...{ id: "m", name, photos: [], displayName: "", aboutMe: "" },
			...{ sexualPosition: null, lookingFor: [], profileTags: [] },
		},
	],
});

beforeEach(() => {
	file = null;
	locked = false;
	vi.spyOn(console, "error").mockImplementation(() => {});
	invoke
		.mockReset()
		.mockImplementation((cmd: string, args?: { content: string }) => {
			if (locked) return Promise.reject(new Error("locked"));
			if (cmd === "moods_save") file = args!.content;
			return Promise.resolve(cmd === "moods_load" ? file : null);
		});
});

it("moves moods out of the settings of an older version", async () => {
	const sealed = new SealedMoods();
	const read = await sealed.read(moods("Top"));
	expect(read).toEqual({ moods: moods("Top"), moved: true });
	expect(JSON.parse(file!)).toEqual(moods("Top"));
	expect(await sealed.write(read.moods)).toEqual({});
});

it("reads them back and saves only what changed", async () => {
	file = JSON.stringify(moods("Top"));
	const sealed = new SealedMoods();
	const read = await sealed.read({});
	expect(read.moods).toEqual(moods("Top"));
	await sealed.write(read.moods);
	expect(invoke).toHaveBeenCalledTimes(1);
	expect(await sealed.write(moods("Relax"))).toEqual({});
	expect(JSON.parse(file)).toEqual(moods("Relax"));
});

it("never loses moods while the key is out of reach", async () => {
	locked = true;
	const old = new SealedMoods();
	expect((await old.read(moods("Top"))).moved).toBe(false);
	expect(await old.write(moods("Top"))).toEqual(moods("Top"));

	file = JSON.stringify(moods("Top"));
	const later = new SealedMoods();
	await later.read({});
	expect(await later.write({})).toEqual({});
	locked = false;
	await expect(later.write(moods("New"))).rejects.toThrow();
	expect(JSON.parse(file)).toEqual(moods("Top"));
});
