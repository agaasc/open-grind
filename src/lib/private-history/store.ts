import { invoke } from "@tauri-apps/api/core";
import z from "zod";

import {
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
	erase: () => call("erase"),
	cover: (enabled) => call("cover", { enabled }),
};
