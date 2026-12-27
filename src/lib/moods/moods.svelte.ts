import {
	preferencesSnapshot,
	setPreferences,
} from "#lib/app-data/preferences.svelte.ts";
import { deletedMood, type Mood, savedMood } from "./model";

export const moodsOf = (profileId: number): Mood[] =>
	preferencesSnapshot().moods[profileId] ?? [];

/** Whole profiles saved in other accounts that are not in this one yet. */
export function moodsElsewhere(profileId: number): Mood[] {
	const here = new Set(moodsOf(profileId).map(({ id }) => id));
	return Object.entries(preferencesSnapshot().moods)
		.filter(([owner]) => owner !== String(profileId))
		.flatMap(([, moods]) => moods)
		.filter(({ id, copies }) => copies !== undefined && !here.has(id));
}

export const saveMood = ({
	profileId,
	mood,
}: {
	profileId: number;
	mood: Mood;
}): Promise<void> =>
	setPreferences({
		moods: savedMood(preferencesSnapshot().moods, String(profileId), mood),
	});

export const deleteMood = ({
	profileId,
	id,
}: {
	profileId: number;
	id: string;
}): Promise<void> =>
	setPreferences({
		moods: deletedMood(preferencesSnapshot().moods, String(profileId), id),
	});
