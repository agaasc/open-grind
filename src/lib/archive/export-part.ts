import { healthItems, medicines, testDays } from "#lib/health/health.svelte.ts";
import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
import { archive, fileDate } from "./archive.svelte.ts";
import { nativeArchive } from "./native.ts";
import { ownSettings, type StampedSettings } from "./settings.ts";

/** What the page asks for. Photos belong to the meets. */
export type Wanted = { meets: boolean; health: boolean; media: boolean };

const OF_MEETS = [
	...(["details", "phones", "socials", "cities", "together"] as const),
];

export function settingsOf(
	all: StampedSettings,
	{ meets, health }: Pick<Wanted, "meets" | "health">,
): StampedSettings {
	const keys = new Set<string>([
		...(meets ? OF_MEETS : []),
		...(health ? ["health"] : []),
	]);
	return Object.fromEntries(
		Object.entries(all).filter(([key]) => keys.has(key)),
	);
}

export const counts = () => ({
	people: privateHistory.people.length,
	meets: privateHistory.meetings.length,
	medicines: medicines().length,
	tests: testDays().length + healthItems("vaccine").length,
});

const nameOf = ({ meets, health }: Wanted): string =>
	meets && health ? "Meets and Health" : meets ? "Meets" : "Health";

/**
 * One sealed file with only these. Answers null when he closed the sheet, or
 * else whether the recovery code is new and has to be shown.
 */
export async function exportPart(wanted: Wanted): Promise<boolean | null> {
	const first = !(await nativeArchive.state()).ready;
	const backup = await nativeArchive.create({
		settings: JSON.stringify(settingsOf(ownSettings(), wanted)),
		records: wanted.meets,
		media: wanted.meets && wanted.media,
		vault: wanted.meets && wanted.media,
		extras: {
			...{ chats: false, chatMedia: false, oldChats: false },
			...{ profiles: false, names: [] },
		},
	});
	try {
		const done = await nativeArchive.export({
			id: backup.id,
			name: `${nameOf(wanted)} ${fileDate(backup.createdAt)}.ogbackup`,
		});
		return done ? first : null;
	} finally {
		// Only the file he keeps, not one more copy in the list.
		await archive.remove(backup.id);
	}
}
