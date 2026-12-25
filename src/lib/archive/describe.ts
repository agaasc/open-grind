import { t } from "#lib/i18n/index.ts";
import { PrivateHistoryError } from "#lib/private-history/store.ts";

/** Says nothing about the private history, which may be hidden. */
export function describeArchiveError(error: unknown): string {
	if (!(error instanceof PrivateHistoryError)) {
		return t("added.archive.errors.failed");
	}
	switch (error.kind) {
		case "cancelled":
			return t("added.archive.errors.cancelled");
		case "noDeviceLock":
			return t("added.archive.errors.noDeviceLock");
		case "keyLost":
			return t("added.archive.errors.keyLost");
		case "wrongCode":
			return t("added.archive.errors.wrongCode");
		case "notArchive":
			return t("added.archive.errors.notArchive");
		case "otherKey":
			return t("added.archive.errors.otherKey");
		case "noFolder":
			return t("added.archive.errors.noFolder");
		case "noCamera":
			return t("added.archive.errors.noCamera");
		default:
			return t("added.archive.errors.failed");
	}
}
