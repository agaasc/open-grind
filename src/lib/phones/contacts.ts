import { invoke } from "@tauri-apps/api/core";
import z from "zod";

import { currentPlatform } from "#lib/platform/os.ts";
import { cleanNumber, isNumber } from "./number";

export const contactsOffered = (): boolean => currentPlatform() === "ios";

/**
 * Opens the contacts of the phone. iOS hands over only the chosen number, and
 * null when none was chosen.
 */
export async function pickFromContacts(): Promise<string | null> {
	const picked = z
		.string()
		.nullable()
		.parse(await invoke("contact_number_pick"));
	if (picked === null) return null;
	const number = cleanNumber(picked);
	if (!isNumber(number)) throw new Error("The contact has no usable number");
	return number;
}
