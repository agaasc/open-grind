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

async function call<T>(
	command: string,
	args?: Record<string, unknown>,
): Promise<T> {
	try {
		return await invoke<T>(`private_history_${command}`, args);
	} catch (error) {
		throw new PrivateHistoryError(errorSchema.catch("failed").parse(error));
	}
}

const addedMediaSchema = z.object({
	kind: z.enum(["photo", "video"]),
	width: z.number().nullable(),
	height: z.number().nullable(),
});

const decoded = (bytes: ArrayBuffer | number[]) =>
	readPrivateRecords(
		JSON.parse(new TextDecoder().decode(new Uint8Array(bytes))),
	);

export const nativePrivateHistoryStore: PrivateHistoryStore = {
	state: () => call("state"),
	setUp: (protection) => call("set_up", { protection }),
	unlock: async () => decoded(await call("unlock")),
	recover: async (options) => decoded(await call("recover", options)),
	lock: () => call("lock"),
	confirm: () => call("confirm"),
	code: () => call("code"),
	protect: (protection) => call("protect", { protection }),
	write: (record) =>
		call("write", {
			record: recordKey(record),
			content: JSON.stringify(record),
		}),
	remove: (record) => call("remove", { record: recordKey(record) }),
	addMedia: async ({ id, media }) => {
		const file =
			media.source === "demo"
				? { source: "staged", id: media.key }
				: mediaFileDescriptor(media);
		const { kind, width, height } = addedMediaSchema.parse(
			await call("media_add", { id, file }),
		);
		return { type: kind, width, height };
	},
	removeMedia: (id) => call("media_remove", { id }),
	erase: () => call("erase"),
	cover: (enabled) => call("cover", { enabled }),
};
