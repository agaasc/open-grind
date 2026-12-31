import { untrack } from "svelte";

import { keepHealthReminders } from "#lib/health/reminders.svelte.ts";
import { preferencesLoaded } from "#lib/app-data/preferences.svelte.ts";
import { keepReminders } from "#lib/meets/reminders.svelte.ts";
import {
	setRemindersByMyMeets,
	together,
} from "#lib/mymeets/together.svelte.ts";
import { appLock } from "./lock.svelte";

/** From here while the switch is on, and Open Grind keeps quiet then. */
export function sendReminders(): () => void {
	return $effect.root(() => {
		$effect(() => {
			// So that the other app knows that this one is there.
			if (appLock.open && together().reminders.at === 0)
				untrack(() => setRemindersByMyMeets(true)).catch(
					(error: unknown) => console.error(error),
				);
		});
		$effect(() =>
			preferencesLoaded() ? untrack(() => keepReminders()) : undefined,
		);
		$effect(() =>
			preferencesLoaded()
				? untrack(() => keepHealthReminders())
				: undefined,
		);
	});
}
