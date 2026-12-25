import {
	preferencesSnapshot,
	setPreferences,
} from "#lib/app-data/preferences.svelte.ts";
import type { Mood } from "./model";

export const moodsOf = (profileId: number): Mood[] =>
	preferencesSnapshot().moods[profileId] ?? [];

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
