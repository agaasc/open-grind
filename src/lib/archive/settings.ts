import z from "zod";

import {
	type Preferences,
	preferencesSnapshot,
	setPreferences,
} from "#lib/app-data/preferences.svelte.ts";
import { deepEqual } from "#lib/util/deep-equal.ts";

/** Only what means the same on another device: no location, no push, no language. */
const SHARED = [
	"accentColor",
	"backdropBlurQuality",
	"chatCacheEnabled",
	"giphyConsent",
	"hapticFeedback",
	"moods",
	"revealMessageRead",
	"revealProfileViews",
	"showMatureContent",
	"stayOnline",
	"units",
] as const satisfies (keyof Preferences)[];
type SharedKey = (typeof SHARED)[number];

const stampedSchema = z.partialRecord(
	z.enum(SHARED),
	z.object({ value: z.unknown(), at: z.number() }),
);
/** Each setting with when it was last changed, 0 for never. */
export type StampedSettings = z.infer<typeof stampedSchema>;

const MEMORY = "archive-settings";

export function readStamped(text: string | null): StampedSettings {
	if (text === null) return {};
	try {
		return stampedSchema.catch({}).parse(JSON.parse(text));
	} catch {
		return {};
	}
}

/** Notes the time for each setting that is not as it was last seen. */
export function stampChanges({
	current,
	seen,
	now,
}: {
	current: Pick<Preferences, SharedKey>;
	seen: StampedSettings;
	now: number;
}): StampedSettings {
	return Object.fromEntries(
		SHARED.map((key) => {
			const known = seen[key];
			const value = current[key];
			if (known === undefined) return [key, { value, at: 0 }];
			return [
				key,
				deepEqual(known.value, value) ? known : { value, at: now },
			];
		}),
	);
}

/** The later change wins, setting by setting. */
export function mergeStamped(
	ours: StampedSettings,
	theirs: StampedSettings,
): StampedSettings {
	const merged = { ...ours };
	for (const key of SHARED) {
		const their = theirs[key];
		if (their !== undefined && their.at > (ours[key]?.at ?? -1)) {
			merged[key] = their;
		}
	}
	return merged;
}

function remember(settings: StampedSettings): void {
	try {
		localStorage.setItem(MEMORY, JSON.stringify(settings));
	} catch (error) {
		console.error(error);
	}
}

export function ownSettings(now = Date.now()): StampedSettings {
	const settings = stampChanges({
		current: preferencesSnapshot(),
		seen: readStamped(localStorage.getItem(MEMORY)),
		now,
	});
	remember(settings);
	return settings;
}

/** Takes over the later changes. Answers all settings as they are now. */
export async function adoptSettings(
	theirs: StampedSettings,
): Promise<StampedSettings> {
	const ours = ownSettings();
	const merged = mergeStamped(ours, theirs);
	const changed = SHARED.filter(
		(key) => !deepEqual(merged[key]?.value, ours[key]?.value),
	);
	if (changed.length > 0) {
		await setPreferences(
			Object.fromEntries(changed.map((key) => [key, merged[key]?.value])),
		);
	}
	// What the app did not accept stays as it is.
	const now = preferencesSnapshot();
	const accepted = Object.fromEntries(
		SHARED.map((key) => [
			key,
			deepEqual(now[key], merged[key]?.value) ? merged[key] : ours[key],
		]),
	) as StampedSettings;
	remember(accepted);
	return accepted;
}
