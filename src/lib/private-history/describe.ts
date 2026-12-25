import { type PlainMessageKey, t } from "#lib/i18n/index.ts";
import type { PersonStatus } from "./model";
import { PrivateHistoryError } from "./store";

export const statusNames = {
	met: "added.private.status.met",
	dating: "added.private.status.dating",
	notForMe: "added.private.status.notForMe",
	notIntoMe: "added.private.status.notIntoMe",
} as const satisfies Record<PersonStatus, PlainMessageKey>;

export const statusColors: Record<PersonStatus, string> = {
	met: "text-green-400",
	dating: "text-pink-400",
	notForMe: "text-orange-400",
	notIntoMe: "text-violet-300",
};

export function describePrivateError(error: unknown): string {
	if (!(error instanceof PrivateHistoryError)) {
		return t("added.private.errors.failed");
	}
	switch (error.kind) {
		case "cancelled":
			return t("added.private.errors.cancelled");
		case "noDeviceLock":
			return t("added.private.errors.noDeviceLock");
		case "keyLost":
			return t("added.private.errors.keyLost");
		case "wrongCode":
			return t("added.private.errors.wrongCode");
		case "alreadySetUp":
		case "notSetUp":
		case "locked":
		case "failed":
			return t("added.private.errors.failed");
	}
}
