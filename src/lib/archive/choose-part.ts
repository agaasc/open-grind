import { showErrorToast } from "#lib/api/error-toast.ts";
import {
	preferencesSnapshot,
	setPreferences,
} from "#lib/app-data/preferences.svelte.ts";
import { t } from "#lib/i18n/index.ts";
import type { BackupPart } from "./parts";

/** Kept for the next backup as well. */
export async function choosePart({
	part,
	chosen,
}: {
	part: BackupPart;
	chosen: boolean;
}): Promise<void> {
	const others = preferencesSnapshot().backupLeavesOut.filter(
		(one) => one !== part,
	);
	try {
		await setPreferences({
			backupLeavesOut: chosen ? others : [...others, part],
		});
	} catch (error) {
		console.error(error);
		showErrorToast({
			label: t("settings.setting.errors.saveFailed"),
			error,
		});
	}
}
