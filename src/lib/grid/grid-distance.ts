import { showErrorToast } from "#lib/api/error-toast.ts";
import { setPreferences } from "#lib/app-data/preferences.svelte.ts";
import { t } from "#lib/i18n/index.ts";
import type { GridDistance } from "./distance-filter";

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
