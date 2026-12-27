import { toast } from "svelte-sonner";

import { t } from "#lib/i18n/index.ts";
import { PrivateHistoryError } from "#lib/private-history/store.ts";
import type { VaultGroup } from "./model";
import type { KeepResult } from "./vault-state.svelte";

export function vaultGroupName(group: VaultGroup): string {
	if (group.profilePhotos) return t("added.vault.profilePhotos");
	if (group.source === "received")
		return group.person ?? t("added.vault.someone");
	return group.title ?? t("media.album.untitled");
}

export function describeVaultError(error: unknown): string {
	if (error instanceof PrivateHistoryError) {
		switch (error.kind) {
			case "cancelled":
				return t("added.vault.errors.cancelled");
			case "noDeviceLock":
				return t("added.vault.errors.noDeviceLock");
			case "keyLost":
				return t("added.vault.errors.keyLost");
			case "noPhotos":
				return t("added.vault.errors.noPhotos");
			default:
				break;
		}
	}
	return t("added.vault.errors.failed");
}

export function reportKept({ saved, failed }: KeepResult): void {
	if (failed > 0) toast.error(t("added.vault.someFailed", { count: failed }));
	else if (saved > 0) toast.success(t("added.vault.saved", { count: saved }));
	else toast.success(t("added.vault.allThere"));
}
