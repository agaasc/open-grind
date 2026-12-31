import {
	preferencesSnapshot,
	setPreferences,
} from "#lib/app-data/preferences.svelte.ts";
import { extra } from "#lib/extras/extras.svelte.ts";
import { showWith, type Together } from "./model";

export const together = (): Together => preferencesSnapshot().together;

/** On one of his devices, whichever that is. */
export const usesMyMeets = (): boolean =>
	extra("myMeets") && together().reminders.at > 0;

const change = (next: Together): Promise<void> =>
	setPreferences({ together: next });

export const setRemindersByMyMeets = (byMyMeets: boolean): Promise<void> =>
	change({ ...together(), reminders: { byMyMeets, at: Date.now() } });

export const setShownWith = (options: {
	media: string;
	id: string;
	on: boolean;
	owner: string | null;
}): Promise<void> =>
	change(showWith({ ...options, together: together(), now: Date.now() }));
