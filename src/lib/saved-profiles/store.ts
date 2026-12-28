import { convertFileSrc, invoke } from "@tauri-apps/api/core";

import { readBitByBit } from "#lib/util/unhurried.ts";
import { recordSchema, type SavedGrid, type SavedProfile } from "./model";

export type SavedRecord = SavedProfile | SavedGrid;

const recordId = (record: SavedRecord): string =>
	record.kind === "profile" ? `p${record.id}` : `grid${record.account}`;

export type SavedProfilesStore = {
	load(): Promise<SavedRecord[]>;
	write(records: SavedRecord[]): Promise<void>;
	remove(options: {
		profiles: SavedProfile[];
		photos: string[];
	}): Promise<void>;
	photo(options: { id: string; url: string }): Promise<void>;
	size(): Promise<number>;
	clear(): Promise<void>;
};

export const nativeSavedProfiles: SavedProfilesStore = {
	async load() {
		const bytes = await invoke<ArrayBuffer | number[]>(
			"saved_profiles_load",
		);
		const records: SavedRecord[] = [];
		await readBitByBit(bytes, (record) => {
			const parsed = recordSchema.safeParse(record);
			if (parsed.success) records.push(parsed.data);
		});
		return records;
	},
	write: (records) =>
		invoke<void>("saved_profiles_write", {
			records: records.map((record) => [
				recordId(record),
				JSON.stringify(record),
			]),
		}),
	remove: ({ profiles, photos }) =>
		invoke<void>("saved_profiles_remove", {
			...{ records: profiles.map(recordId), photos },
		}),
	photo: (options) => invoke<void>("saved_profiles_photo", options),
	size: () => invoke<number>("saved_profiles_size"),
	clear: () => invoke<void>("saved_profiles_clear"),
};

/** The copy on this device. */
export const savedPhotoUrl = (id: string): string =>
	convertFileSrc(`s${id}`, "ogmedia");
