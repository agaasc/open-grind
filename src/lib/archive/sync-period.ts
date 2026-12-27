/** Minutes between two syncs, null for only by hand, 0 after each change. */
export const syncPeriods = [0, 15, 60, 360, 1440, null] as const;
export type SyncPeriod = (typeof syncPeriods)[number];

const USUAL: SyncPeriod = 60;
/** So that a folder out of reach is not asked again and again. */
export const RETRY_MS = 5 * 60 * 1000;

export type SyncPart = "settings" | "journal" | "vault";
export type SyncTimes = Partial<Record<SyncPart, number>>;

export function readPeriod(text: string | null): SyncPeriod {
	return (
		syncPeriods.find(
			(period) => String(period) === text && text !== null,
		) ?? (text === "null" ? null : USUAL)
	);
}

/**
 * Whether one of these parts has waited long enough. The journal and the vault
 * sync only while they are open, so each part has a time of its own.
 */
export function isDue({
	period,
	parts,
	done,
	triedAt,
	now,
}: {
	period: SyncPeriod;
	parts: readonly SyncPart[];
	done: SyncTimes;
	triedAt: number;
	now: number;
}): boolean {
	if (period === null || (now >= triedAt && now - triedAt < RETRY_MS))
		return false;
	return parts.some((part) => {
		const at = done[part];
		// A clock that was set back must not stop it for good.
		return at === undefined || at > now || now - at >= period * 60_000;
	});
}
