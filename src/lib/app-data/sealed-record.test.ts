import { beforeEach, expect, it, vi } from "vitest";

import { phrasesSchema } from "#lib/phrases/model.ts";
import { SealedRecord } from "./sealed-record";

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({ invoke }));

const EMPTY = { device: {}, copies: {} };
const some = { device: { a: { text: "Hi", rank: 0, at: 1 } }, copies: {} };
const record = () =>
	new SealedRecord({ name: "phrases", schema: phrasesSchema });

beforeEach(() => invoke.mockReset());

it("hands the list to the encrypted file and leaves none in the settings", async () => {
	invoke.mockResolvedValue(null);
	const sealed = record();
	expect(await sealed.read(some)).toEqual(EMPTY);
	expect(await sealed.write(some)).toEqual(EMPTY);
	await sealed.write(some);
	expect(invoke.mock.calls).toEqual([
		["phrases_load"],
		["phrases_save", { content: JSON.stringify(some) }],
	]);
});

it("keeps a list it can not open, and the other settings can be saved", async () => {
	vi.spyOn(console, "error").mockReturnValue(undefined);
	invoke.mockRejectedValueOnce(new Error("locked"));
	const sealed = record();
	const read = await sealed.read(EMPTY);
	expect(await sealed.write(read)).toEqual(EMPTY);
	await expect(sealed.write(some)).rejects.toThrow("could not be opened");
	expect(invoke).toHaveBeenCalledOnce();
});
