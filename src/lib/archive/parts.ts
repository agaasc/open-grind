import type { StampedSettings } from "./settings";

/** What a backup can hold, in the order of the list. */
export const backupParts = [
	"settings",
	"numbers",
	"chats",
	"chatMedia",
	"oldChats",
	"vault",
	"profiles",
] as const;
export type BackupPart = (typeof backupParts)[number];

/** Photos without their chat would belong to nothing. */
export function chosenParts(leftOut: readonly string[]): Set<BackupPart> {
	const chosen = new Set(
		backupParts.filter((part) => !leftOut.includes(part)),
	);
	if (!chosen.has("chats")) chosen.delete("chatMedia");
	return chosen;
}

const isNumbers = (key: string) =>
	["details", "phones", "socials"].includes(key);

/** The settings that belong to the chosen parts, null for none. */
export function settingsFor({
	settings,
	chosen,
}: {
	settings: StampedSettings;
	chosen: ReadonlySet<BackupPart>;
}): StampedSettings | null {
	if (!chosen.has("settings") && !chosen.has("numbers")) return null;
	return Object.fromEntries(
		Object.entries(settings).filter(([key]) =>
			chosen.has(isNumbers(key) ? "numbers" : "settings"),
		),
	);
}
