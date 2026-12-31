import { decode, encode } from "@msgpack/msgpack";
import { toast } from "svelte-sonner";
import z from "zod";

import { backdropBlurCalibrationSchema } from "#lib/blur/calibration/decide.ts";
import { backdropBlurQualitySchema } from "#lib/blur/quality.ts";
import { getRegionalSettings, t } from "#lib/i18n/index.ts";
import { gridSearchFiltersSchema } from "#lib/model/browse/grid/filters.ts";
import { geohashSchema } from "#lib/model/geohash.ts";
import { citiesSchema } from "#lib/cities/model.ts";
import { detailsSchema } from "#lib/details/model.ts";
import { moodsSchema } from "#lib/moods/model.ts";
import { SealedMoods } from "#lib/moods/sealed.ts";
import { phonesSchema } from "#lib/phones/model.ts";
import { socialsSchema } from "#lib/socials/model.ts";
import { phrasesSchema } from "#lib/phrases/model.ts";
import { healthSchema } from "#lib/health/model.ts";
import { togetherSchema } from "#lib/mymeets/model.ts";
import { placesSchema } from "#lib/places/model.ts";
import { rightNowFeedFiltersSchema } from "#lib/model/right-now/filters.ts";
import {
	languageSyncSchema,
	languageTagSchema,
} from "#lib/platform/language-sync.ts";
import {
	regionalSettingsArrived,
	regionalSettingsArrivedInTime,
} from "#lib/platform/regional-settings.ts";
import { unitSystemFor, unitSystemSchema } from "#lib/util/units.ts";
import { existsAppDataFile, readAppDataFile, writeAppDataFileAtomic } from ".";
import { listFiltersSchema } from "./list-filters";
import { SealedRecord } from "./sealed-record";

const distanceSchema = z.object({
	metres: z.number().positive(),
	hidden: z.boolean(),
});

const preferencesSchema = z.object({
	accentColor: z
		.string()
		.regex(/^#[0-9a-f]{6}$/)
		.nullable()
		.default(null)
		.catch(null),
	autoUpdateLocation: z.boolean().default(false),
	backdropBlurCalibration: backdropBlurCalibrationSchema
		.nullable()
		.default(null)
		.catch(null),
	backdropBlurQuality: backdropBlurQualitySchema
		.nullable()
		.default(null)
		.catch(null),
	/** Parts by name, so that a new one is in it until someone says no. */
	backupLeavesOut: z.array(z.string()).default([]).catch([]),
	chatCacheEnabled: z.boolean().default(true),
	chatCacheMedia: z.boolean().default(false),
	chatCachePaused: z.boolean().default(false),
	chatDetailsOffered: z.boolean().default(true),
	cities: citiesSchema.default({}).catch({}),
	commandCenter: z.boolean().default(true),
	confirmAccountSwitch: z.boolean().default(false),
	geohash: geohashSchema.nullable().default(null),
	giphyConsent: z.boolean().default(false),
	hapticFeedback: z.boolean().default(true),
	keepAlive: z.enum(["off", "work", "always"]).default("off").catch("off"),
	keepProfilesDays: z.number().positive().nullable().default(90).catch(90),
	language: languageTagSchema.nullable().default(null).catch(null),
	languageSync: languageSyncSchema.nullable().default(null).catch(null),
	onboardingComplete: z.boolean().default(false),
	gridDistance: distanceSchema.nullable().default(null).catch(null),
	rightNowDistance: distanceSchema.nullable().default(null).catch(null),
	gridSearchFilters: gridSearchFiltersSchema.optional(),
	listFilters: listFiltersSchema
		.default(listFiltersSchema.parse({}))
		.catch(listFiltersSchema.parse({})),
	details: detailsSchema.default({}).catch({}),
	moods: moodsSchema.default({}).catch({}),
	notificationsEnabled: z.boolean().default(false),
	phones: phonesSchema.default({}).catch({}),
	saveProfiles: z.boolean().default(true),
	socials: socialsSchema.default({}).catch({}),
	phrases: phrasesSchema
		.default({ device: {}, copies: {} })
		.catch({ device: {}, copies: {} }),
	places: placesSchema.default({}).catch({}),
	health: healthSchema.default({}).catch({}),
	together: togetherSchema
		.default(togetherSchema.parse({}))
		.catch(togetherSchema.parse({})),
	revealMessageRead: z.boolean().default(false),
	revealProfileViews: z.boolean().default(false),
	rightNowFeedFilters: rightNowFeedFiltersSchema.optional(),
	stayOnline: z.boolean().default(true),
	systemUnitsPending: z.boolean().default(false),
	units: unitSystemSchema.default("metric"),
});

export type Preferences = z.infer<typeof preferencesSchema>;

/** Everything as it is before anybody touches it. */
export const defaultPreferences = (): Preferences =>
	preferencesSchema.parse({});

export type BooleanPreference = {
	[Key in keyof Preferences]-?: Preferences[Key] extends boolean
		? Key
		: never;
}[keyof Preferences];

let writeQueue: Promise<unknown> = Promise.resolve();
/** Raw, so that what did not change is the very same as before. */
let snapshot = $state.raw<Preferences>(preferencesSchema.parse({}));
let loaded = $state(false);

function enqueueWrite<T>(task: () => Promise<T>): Promise<T> {
	const run = writeQueue.then(task);
	writeQueue = run.then(
		() => undefined,
		() => undefined,
	);
	return run;
}

let cache: Preferences | null = null;
let hydrating: Promise<Preferences> | null = null;

function publish(preferences: Preferences): void {
	cache = preferences;
	snapshot = preferences;
	loaded = true;
}

function adoptSystemUnitsOnArrival(): void {
	void regionalSettingsArrived()
		.then(() =>
			enqueueWrite(async () => {
				const current = await getPreferences();
				if (!current.systemUnitsPending) return;
				const preferences = preferencesSchema.parse({
					...current,
					units: unitSystemFor(
						getRegionalSettings().measurementSystem,
					),
					systemUnitsPending: false,
				});
				await writePreferences(preferences);
				publish(preferences);
			}),
		)
		.catch(console.error);
}

async function withSystemUnits(
	preferences: Partial<Preferences>,
): Promise<Preferences> {
	const arrived = await regionalSettingsArrivedInTime();
	if (!arrived) adoptSystemUnitsOnArrival();
	const measurementSystem = arrived
		? getRegionalSettings().measurementSystem
		: undefined;
	return preferencesSchema.parse({
		...preferences,
		units: unitSystemFor(measurementSystem),
		systemUnitsPending: !arrived,
	});
}

const sealedMoods = new SealedMoods();
const sealedCities = new SealedRecord({ name: "cities", schema: citiesSchema });
const sealedDetails = new SealedRecord({
	name: "details",
	schema: detailsSchema,
});
const sealedSocials = new SealedRecord({
	name: "socials",
	schema: socialsSchema,
});
const sealedPhones = new SealedRecord({ name: "phones", schema: phonesSchema });
const sealedPhrases = new SealedRecord({
	name: "phrases",
	schema: phrasesSchema,
});
const sealedFilters = new SealedRecord({
	name: "filters",
	schema: listFiltersSchema,
});
const sealedPlaces = new SealedRecord({ name: "places", schema: placesSchema });
const sealedHealth = new SealedRecord({ name: "health", schema: healthSchema });
const sealedTogether = new SealedRecord({
	name: "together",
	schema: togetherSchema,
});

async function writePreferences(preferences: Preferences): Promise<void> {
	const moods = await sealedMoods.write(preferences.moods);
	const cities = await sealedCities.write(preferences.cities);
	const places = await sealedPlaces.write(preferences.places);
	const health = await sealedHealth.write(preferences.health);
	const together = await sealedTogether.write(preferences.together);
	const phones = await sealedPhones.write(preferences.phones);
	const socials = await sealedSocials.write(preferences.socials);
	const details = await sealedDetails.write(preferences.details);
	const phrases = await sealedPhrases.write(preferences.phrases);
	const listFilters = await sealedFilters.write(preferences.listFilters);
	await writeAppDataFileAtomic({
		path: "preferences.data",
		content: encode({
			...preferences,
			moods,
			cities,
			places,
			health,
			together,
			phones,
			socials,
			details,
			phrases,
			listFilters,
		}),
	});
}

async function readStoredPreferences(): Promise<Preferences | undefined> {
	if (!(await existsAppDataFile("preferences.data"))) return undefined;
	const bytes = await readAppDataFile("preferences.data");
	const stored = preferencesSchema.parse(decode(bytes));
	const { moods, moved } = await sealedMoods.read(stored.moods);
	const cities = await sealedCities.read(stored.cities);
	const places = await sealedPlaces.read(stored.places);
	const health = await sealedHealth.read(stored.health);
	const together = await sealedTogether.read(stored.together);
	const phones = await sealedPhones.read(stored.phones);
	const socials = await sealedSocials.read(stored.socials);
	const details = await sealedDetails.read(stored.details);
	const phrases = await sealedPhrases.read(stored.phrases);
	const listFilters = await sealedFilters.read(stored.listFilters);
	const preferences = {
		...stored,
		moods,
		cities,
		places,
		health,
		together,
		phones,
		socials,
		details,
		phrases,
		listFilters,
	};
	if (moved) await writePreferences(preferences).catch(console.error);
	return preferences;
}

async function readFromDisk(): Promise<Preferences> {
	const stored = await readStoredPreferences();
	if (stored !== undefined && !stored.systemUnitsPending) return stored;
	const preferences = await withSystemUnits(stored ?? {});
	if (!preferences.systemUnitsPending)
		await writePreferences(preferences).catch(console.error);
	return preferences;
}

export async function getPreferences(): Promise<Preferences> {
	if (cache !== null) return structuredClone(cache);
	hydrating ??= readFromDisk()
		.then((preferences) => {
			publish(preferences);
			return preferences;
		})
		.catch((error: unknown) => {
			console.error(error);
			toast.error(t("settings.preferences.errors.loadFailed"), {
				action: {
					label: t("settings.preferences.reset"),
					onClick: () => void resetToDefaults(),
				},
				duration: 10000,
				id: "load-preferences-error",
			});
			throw error;
		})
		.finally(() => {
			hydrating = null;
		});
	return structuredClone(await hydrating);
}

export function preferencesSnapshot(): Preferences {
	return snapshot;
}

export function preferencesLoaded(): boolean {
	return loaded;
}

export async function hydratePreferences(): Promise<void> {
	await getPreferences();
}

export async function setPreferences(
	newValues: Partial<Preferences>,
): Promise<void> {
	// Values built from the settings on screen hold live objects, which can not
	// be cloned. One of them would keep all settings from being read again.
	const changes = $state.snapshot(newValues) as Partial<Preferences>;
	await enqueueWrite(async () => {
		if (cache === null) await getPreferences();
		const oldValues = cache ?? (await getPreferences());
		// Only the new ones are read. There can be many pictures in the others.
		const checked = preferencesSchema.parse(changes);
		const preferences: Preferences = {
			...oldValues,
			...Object.fromEntries(
				Object.keys(changes).map((key) => [
					key,
					checked[key as keyof Preferences],
				]),
			),
			systemUnitsPending:
				oldValues.systemUnitsPending && changes.units === undefined,
		};
		await writePreferences(preferences);
		publish(preferences);
	});
}

async function resetToDefaults(): Promise<void> {
	await enqueueWrite(async () => {
		const preferences = await withSystemUnits({});
		await writePreferences(preferences);
		publish(preferences);
	});
	window.location.reload();
}

const accountPreferenceKeys = [
	"autoUpdateLocation",
	"chatCachePaused",
	"geohash",
	"gridSearchFilters",
	"notificationsEnabled",
	"rightNowFeedFilters",
] as const;

export async function clearAccountPreferences(): Promise<void> {
	await enqueueWrite(async () => {
		const kept: Partial<Preferences> = { ...(await getPreferences()) };
		for (const key of accountPreferenceKeys) delete kept[key];
		const preferences = preferencesSchema.parse(kept);
		publish(preferences);
		await writePreferences(preferences);
	});
}
