import { invoke } from "@tauri-apps/api/core";
import z from "zod";

import { mediaFileDescriptor } from "#lib/platform/media-file.ts";
import type { PickedMedia } from "#lib/platform/media-picker.ts";
import {
	type PersonMedia,
	type PrivateRecord,
	type PrivateRecords,
	readPrivateRecords,
	recordKey,
} from "./model";

const errorSchema = z.enum([
	"cancelled",
	"noDeviceLock",
	"keyLost",
	"wrongCode",
	"alreadySetUp",
	"notSetUp",
	"locked",
	"notMedia",
	"tooLarge",
	"noPhotos",
	"notArchive",
	"otherKey",
	"noFolder",
	"noCamera",
	"failed",
]);
export type PrivateHistoryErrorKind = z.infer<typeof errorSchema>;

export class PrivateHistoryError extends Error {
	constructor(readonly kind: PrivateHistoryErrorKind) {
		super(`Private history: ${kind}`);
	}
}

export type KeyProtection = {
	passcode: boolean;
	currentBiometricsOnly: boolean;
};

export type PrivateHistoryStore = {
	state(): Promise<{ available: boolean; setUp: boolean }>;
	setUp(protection: KeyProtection): Promise<string>;
	unlock(): Promise<PrivateRecords>;
	/** Without Face ID, null when it may not stay on. */
	reopen(): Promise<PrivateRecords | null>;
	/** Whether it opens at the next start without Face ID. */
	stay(on: boolean): Promise<void>;
	/** Every record again, after others were added. */
	reload(): Promise<PrivateRecords>;
	recover(options: {
		code: string;
		protection: KeyProtection;
	}): Promise<PrivateRecords>;
	lock(): Promise<void>;
	confirm(): Promise<void>;
	code(): Promise<string>;
	protect(protection: KeyProtection): Promise<void>;
	write(record: PrivateRecord): Promise<void>;
	remove(record: PrivateRecord): Promise<void>;
	addMedia(options: {
		id: string;
		media: PickedMedia;
	}): Promise<Omit<PersonMedia, "id" | "addedAt">>;
	removeMedia(id: string): Promise<void>;
	erase(): Promise<void>;
	cover(enabled: boolean): Promise<void>;
};

export async function call<T>(
	command: string,
	args?: Record<string, unknown>,
): Promise<T> {
	try {
		return await invoke<T>(command, args);
	} catch (error) {
		throw new PrivateHistoryError(errorSchema.catch("failed").parse(error));
	}
}

export const addedMediaSchema = z
	.object({
		kind: z.enum(["photo", "video"]),
		width: z.number().nullable(),
		height: z.number().nullable(),
	})
	.transform(({ kind, width, height }) => ({ type: kind, width, height }));

const decoded = (bytes: ArrayBuffer | number[]) =>
	readPrivateRecords(
		JSON.parse(new TextDecoder().decode(new Uint8Array(bytes))),
	);

export const nativePrivateHistoryStore: PrivateHistoryStore = {
	state: () => call("private_history_state"),
	setUp: (protection) => call("private_history_set_up", { protection }),
	unlock: async () => decoded(await call("private_history_unlock")),
	reopen: async () => {
		try {
			return decoded(await call("private_history_reopen"));
		} catch (error) {
			if (error instanceof PrivateHistoryError && error.kind === "locked")
				return null;
			throw error;
		}
	},
	stay: (on) => call("private_history_stay", { on }),
	reload: async () => decoded(await call("private_history_reload")),
	recover: async (options) =>
		decoded(await call("private_history_recover", options)),
	lock: () => call("private_history_lock"),
	confirm: () => call("private_history_confirm"),
	code: () => call("private_history_code"),
	protect: (protection) => call("private_history_protect", { protection }),
	write: (record) =>
		call("private_history_write", {
			record: recordKey(record),
			content: JSON.stringify(record),
		}),
	remove: (record) =>
		call("private_history_remove", { record: recordKey(record) }),
	addMedia: async ({ id, media }) => {
		const file =
			media.source === "demo"
				? { source: "staged", id: media.key }
				: mediaFileDescriptor(media);
		return addedMediaSchema.parse(
			await call("private_history_media_add", { id, file }),
		);
	},
	removeMedia: (id) => call("private_history_media_remove", { id }),
	erase: () => call("private_history_erase"),
	cover: (enabled) => call("private_history_cover", { enabled }),
};
