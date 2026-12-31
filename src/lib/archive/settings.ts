import z from "zod";

import {
	defaultPreferences,
	type Preferences,
	preferencesSnapshot,
	setPreferences,
} from "#lib/app-data/preferences.svelte.ts";
import { filtersArrived } from "#lib/app-data/persisted-filters-state.svelte.ts";
import { citiesSchema, mergeCities } from "#lib/cities/model.ts";
import { detailsSchema, mergeDetails } from "#lib/details/model.ts";
import { healthSchema, mergeHealth } from "#lib/health/model.ts";
import { mergeTogether, togetherSchema } from "#lib/mymeets/model.ts";
import { mergeMoods, moodsSchema } from "#lib/moods/model.ts";
import { mergePhones, phonesSchema } from "#lib/phones/model.ts";
import { mergePhrases, phrasesSchema } from "#lib/phrases/model.ts";
import { mergePlaces, placesSchema } from "#lib/places/model.ts";
import { mergeSocials, socialsSchema } from "#lib/socials/model.ts";
import { deepEqual } from "#lib/util/deep-equal.ts";

/** Only what means the same on another device: not where he is, no push, no language. */
const SHARED = [
	"accentColor",
	"backdropBlurQuality",
	"chatCacheEnabled",
	"cities",
	"giphyConsent",
	"gridDistance",
	"gridSearchFilters",
	"hapticFeedback",
	"health",
	"moods",
	"phones",
	"phrases",
	"places",
	"details",
	"revealMessageRead",
	"revealProfileViews",
	"rightNowDistance",
	"rightNowFeedFilters",
	"socials",
	"stayOnline",
	"together",
	"units",
] as const satisfies (keyof Preferences)[];
type SharedKey = (typeof SHARED)[number];

const stampSchema = z.object({ value: z.unknown(), at: z.number() });
/** Each setting with when it was last changed, 0 for never. */
export type StampedSettings = Partial<
	Record<SharedKey, z.infer<typeof stampSchema>>
>;

const MEMORY = "archive-settings";

export function readStamped(text: string | null): StampedSettings {
	if (text === null) return {};
	try {
		const all = z.record(z.string(), z.unknown()).parse(JSON.parse(text));
		// One that a newer version added does not keep the others out.
		return Object.fromEntries(
			SHARED.flatMap((key) => {
				const stamp = stampSchema.safeParse(all[key]);
				return stamp.success ? [[key, stamp.data]] : [];
			}),
		);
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

type Stamp = z.infer<typeof stampSchema>;

/**
 * Nobody knows when a setting was made that was there before the first look.
 * Then one that somebody chose counts more than one nobody touched.
 */
function isLater(key: SharedKey, their: Stamp, our?: Stamp): boolean {
	if (our === undefined) return true;
	if (their.at !== our.at) return their.at > our.at;
	const untouched = ({ value }: Stamp) =>
		deepEqual(value, defaultPreferences()[key]);
	if (untouched(our) || untouched(their)) return !untouched(their);
	// Both devices have to come to the same answer.
	return (
		(JSON.stringify(their.value) ?? "") > (JSON.stringify(our.value) ?? "")
	);
}

/**
 * The later change wins, setting by setting, for cities, phone
 * numbers, social accounts and details by person, for places by place
 * and for saved messages and moods one by one.
 */
export function mergeStamped(
	ours: StampedSettings,
	theirs: StampedSettings,
): StampedSettings {
	const merged = { ...ours };
	for (const key of SHARED) {
		const their = theirs[key];
		if (their !== undefined && isLater(key, their, ours[key])) {
			merged[key] = their;
		}
	}
	const [worn, brought] = [ours.moods, theirs.moods];
	if (worn !== undefined && brought !== undefined) {
		const read = moodsSchema.catch({});
		const [newer, older] =
			merged.moods === brought ? [brought, worn] : [worn, brought];
		merged.moods = {
			value: mergeMoods(read.parse(newer.value), read.parse(older.value)),
			at: newer.at,
		};
	}
	const [our, their] = [ours.cities, theirs.cities];
	if (our !== undefined && their !== undefined) {
		const read = citiesSchema.catch({});
		merged.cities = {
			value: mergeCities(read.parse(our.value), read.parse(their.value)),
			at: Math.max(our.at, their.at),
		};
	}
	const [had, sent] = [ours.phones, theirs.phones];
	if (had !== undefined && sent !== undefined) {
		const read = phonesSchema.catch({});
		merged.phones = {
			value: mergePhones(read.parse(had.value), read.parse(sent.value)),
			at: Math.max(had.at, sent.at),
		};
	}
	const [kept, given] = [ours.socials, theirs.socials];
	if (kept !== undefined && given !== undefined) {
		const read = socialsSchema.catch({});
		merged.socials = {
			value: mergeSocials(
				read.parse(kept.value),
				read.parse(given.value),
			),
			at: Math.max(kept.at, given.at),
		};
	}
	const [noted, learned] = [ours.details, theirs.details];
	if (noted !== undefined && learned !== undefined) {
		const read = detailsSchema.catch({});
		merged.details = {
			value: mergeDetails(
				read.parse(noted.value),
				read.parse(learned.value),
			),
			at: Math.max(noted.at, learned.at),
		};
	}
	const [mine, others] = [ours.phrases, theirs.phrases];
	if (mine !== undefined && others !== undefined) {
		const read = phrasesSchema.catch({ device: {}, copies: {} });
		merged.phrases = {
			value: mergePhrases(
				read.parse(mine.value),
				read.parse(others.value),
			),
			at: Math.max(mine.at, others.at),
		};
	}
	const [here, there] = [ours.places, theirs.places];
	if (here !== undefined && there !== undefined) {
		const read = placesSchema.catch({});
		merged.places = {
			value: mergePlaces(read.parse(here.value), read.parse(there.value)),
			at: Math.max(here.at, there.at),
		};
	}
	const [healthHere, healthThere] = [ours.health, theirs.health];
	if (healthHere !== undefined && healthThere !== undefined) {
		const read = healthSchema.catch({});
		merged.health = {
			value: mergeHealth(
				read.parse(healthHere.value),
				read.parse(healthThere.value),
			),
			at: Math.max(healthHere.at, healthThere.at),
		};
	}
	const [ourWord, theirWord] = [ours.together, theirs.together];
	if (ourWord !== undefined && theirWord !== undefined) {
		const read = togetherSchema.catch(togetherSchema.parse({}));
		merged.together = {
			value: mergeTogether(
				read.parse(ourWord.value),
				read.parse(theirWord.value),
			),
			at: Math.max(ourWord.at, theirWord.at),
		};
	}
	return merged;
}

/**
 * These are encrypted on this device, so this note, which is not, only has a
 * number that changes with them.
 */
const SEALED = [
	"moods",
	"cities",
	"details",
	"health",
	"phones",
	"phrases",
	"places",
	"socials",
	"together",
] as const;

function noted(settings: StampedSettings): StampedSettings {
	const notes = { ...settings };
	for (const key of SEALED) {
		const setting = notes[key];
		if (setting !== undefined && typeof setting.value !== "string")
			notes[key] = { ...setting, value: fingerprint(setting.value) };
	}
	return notes;
}

/** They hold pictures, and the same one is asked for again and again. */
const fingerprints = new WeakMap<object, string>();

function fingerprint(value: unknown): string {
	if (typeof value !== "object" || value === null) return madeOf(value);
	const known = fingerprints.get(value) ?? madeOf(value);
	fingerprints.set(value, known);
	return known;
}

function madeOf(value: unknown): string {
	const text = JSON.stringify(value) ?? "";
	let [a, b] = [0x811c9dc5, 0x1000193];
	for (let index = 0; index < text.length; index++) {
		const code = text.charCodeAt(index);
		a = Math.imul(a ^ code, 2654435761);
		b = Math.imul(b ^ code, 1597334677);
	}
	return `${text.length}.${a >>> 0}.${b >>> 0}`;
}

function remember(settings: StampedSettings): void {
	try {
		localStorage.setItem(MEMORY, JSON.stringify(noted(settings)));
	} catch (error) {
		console.error(error);
	}
}

export function ownSettings(now = Date.now()): StampedSettings {
	const current = preferencesSnapshot();
	const seen = readStamped(localStorage.getItem(MEMORY));
	for (const key of SEALED) {
		const known = seen[key];
		if (known?.value === fingerprint(current[key]))
			known.value = current[key];
	}
	const settings = stampChanges({ current, seen, now });
	remember(settings);
	return settings;
}

/** Short, and another one after any change of a shared setting. */
export const settingsMark = (): string => JSON.stringify(noted(ownSettings()));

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
		filtersArrived(changed);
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

/** An older version noted the moods themselves. */
function forgetNotedMoods(): void {
	if (typeof localStorage === "undefined") return;
	const seen = readStamped(localStorage.getItem(MEMORY));
	if (seen.moods !== undefined && typeof seen.moods.value !== "string")
		remember(seen);
}
forgetNotedMoods();
