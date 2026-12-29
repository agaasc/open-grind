import { extra } from "#lib/extras/extras.svelte.ts";
import { showErrorToast } from "#lib/api/error-toast.ts";
import {
	preferencesSnapshot,
	setPreferences,
} from "#lib/app-data/preferences.svelte.ts";
import { t } from "#lib/i18n/index.ts";
import type { GridDistance } from "./distance-filter";

/** The limit in Browse, null for none. */
export const gridLimit = (): GridDistance | null =>
	extra("distance") ? (preferencesSnapshot().gridDistance ?? null) : null;

/** The one in Right Now, which is a setting of its own. */
export const rightNowLimit = (): GridDistance | null =>
	extra("distance") ? (preferencesSnapshot().rightNowDistance ?? null) : null;

/** Stays set until it is taken away, like the age. */
export async function setGridDistance(
	limit: GridDistance | null,
	{ rightNow = false }: { rightNow?: boolean } = {},
): Promise<void> {
	try {
		await setPreferences(
			rightNow ? { rightNowDistance: limit } : { gridDistance: limit },
		);
	} catch (error) {
		console.error(error);
		showErrorToast({ label: t("added.distance.saveFailed"), error });
	}
}
