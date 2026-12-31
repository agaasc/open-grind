import { convertFileSrc } from "@tauri-apps/api/core";
import z from "zod";

import { mediaFileDescriptor } from "#lib/platform/media-file.ts";
import type { PickedMedia } from "#lib/platform/media-picker.ts";
import { addedMediaSchema, call } from "#lib/private-history/store.ts";
import {
	readVaultItems,
	recordOf,
	type VaultItem,
	type VaultSource,
} from "./model";
import { readBitByBit } from "#lib/util/unhurried.ts";

const keptSchema = z.intersection(
	addedMediaSchema,
	z.object({ size: z.number() }),
);
export type KeptFile = z.infer<typeof keptSchema>;

export type VaultStore = {
	state(): Promise<{ available: boolean; setUp: boolean }>;
	/** Asks for Face ID, and makes the vault the first time. */
	open(): Promise<VaultItem[]>;
	lock(): Promise<void>;
	cover(enabled: boolean): Promise<void>;
	/** Fetches one from Grindr, or from an old chat here, and seals it. */
	keep(options: { id: string; source: VaultSource }): Promise<KeptFile>;
	/** Seals one that he picked on this device. */
	keepFile(options: { id: string; media: PickedMedia }): Promise<KeptFile>;
	/** Fetches one from Grindr, straight into the Photos app. */
	savePhoto(source: { url: string; video: boolean }): Promise<void>;
	write(item: VaultItem): Promise<void>;
	remove(ids: string[]): Promise<void>;
	startOver(): Promise<void>;
	/** False when the person closed the sheet. */
	letOut(options: {
		ids: string[];
		way: "photos" | "share";
	}): Promise<boolean>;
};

export const nativeVaultStore: VaultStore = {
	state: () => call("photo_vault_state"),
	open: async () => {
		const bytes = await call<ArrayBuffer | number[]>("photo_vault_open");
		const items: VaultItem[] = [];
		await readBitByBit(bytes, (record) =>
			items.push(...readVaultItems([record])),
		);
		return items;
	},
	lock: () => call("photo_vault_lock"),
	cover: (enabled) => call("photo_vault_cover", { enabled }),
	keep: async ({ id, source: { url, video, saved } }) =>
		keptSchema.parse(
			await call("photo_vault_keep", { id, url, video, saved }),
		),
	keepFile: async ({ id, media }) =>
		keptSchema.parse(
			await call("photo_vault_keep_file", {
				id,
				file:
					media.source === "demo"
						? { source: "staged", id: media.key }
						: mediaFileDescriptor(media),
			}),
		),
	savePhoto: (source) => call("photo_vault_save_photo", source),
	write: (item) =>
		call("photo_vault_write", {
			record: recordOf(item.id),
			content: JSON.stringify(item),
		}),
	remove: (ids) =>
		call("photo_vault_remove", {
			items: ids.map((id) => ({ record: recordOf(id), media: id })),
		}),
	startOver: () => call("photo_vault_start_over"),
	letOut: async (options) =>
		z.boolean().parse(await call("photo_vault_let_out", options)),
};

const roomSchema = z.object({
	sizes: z.array(z.number()),
	free: z.number().nullable(),
});

/** How large pictures on this device are, 0 for one that is not there. */
export const roomFor = async (
	items: { account: number; message: string }[],
): Promise<z.infer<typeof roomSchema>> =>
	roomSchema.parse(await call("photo_vault_room", { items }));

/** Answers only while the vault is open. */
export function vaultMediaUrl({
	id,
	small = false,
}: {
	id: string;
	small?: boolean;
}): string {
	return convertFileSrc(`k${id}${small ? ".small" : ""}`, "ogmedia");
}
