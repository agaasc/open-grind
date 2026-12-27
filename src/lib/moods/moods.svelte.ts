import {
	preferencesSnapshot,
	setPreferences,
} from "#lib/app-data/preferences.svelte.ts";
import type { Mood } from "./model";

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

async function change(
	profileId: number,
	edit: (moods: Mood[]) => Mood[],
): Promise<void> {
	const { moods } = preferencesSnapshot();
	await setPreferences({
		moods: { ...moods, [profileId]: edit(moodsOf(profileId)) },
	});
}

export const saveMood = ({
	profileId,
	mood,
}: {
	profileId: number;
	mood: Mood;
}): Promise<void> =>
	change(profileId, (moods) =>
		moods.some(({ id }) => id === mood.id)
			? moods.map((one) => (one.id === mood.id ? mood : one))
			: [...moods, mood],
	);

export const deleteMood = ({
	profileId,
	id,
}: {
	profileId: number;
	id: string;
}): Promise<void> =>
	change(profileId, (moods) => moods.filter((mood) => mood.id !== id));
