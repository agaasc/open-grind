import { toast } from "svelte-sonner";

import { t } from "#lib/i18n/index.ts";

/** For a tap that saves at once: says so only when it did not work. */
export function act(work: Promise<unknown>): void {
	work.catch((error: unknown) => {
		console.error(error);
		toast.error(t("added.health.error"));
	});
}
