import { showErrorToast } from "#lib/api/error-toast.ts";
import { setPreferences } from "#lib/app-data/preferences.svelte.ts";
import { t } from "#lib/i18n/index.ts";
import type { GridDistance } from "./distance-filter";

/** Stays set until it is taken away, like the age. */
export async function setGridDistance(
	gridDistance: GridDistance | null,
): Promise<void> {
	try {
		await setPreferences({ gridDistance });
	} catch (error) {
		console.error(error);
		showErrorToast({ label: t("added.distance.saveFailed"), error });
	}
}
