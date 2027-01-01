import z from "zod";

/** What it is for decides its rules. Everything else is `other`. */
export const medicineKinds = [
	"hiv",
	"prepDaily",
	"prepOnDemand",
	"doxy",
	"erection",
	/** Loperamide, for the bottoming assistant. */
	"stool",
	"other",
] as const;
export type MedicineKind = (typeof medicineKinds)[number];

const medicineSchema = z.object({
	kind: z.literal("medicine"),
	use: z.enum(medicineKinds),
	name: z.string(),
	/** Minutes after midnight, for what is taken every day. */
	times: z.array(z.number()).default([]),
	pills: z.number().default(1),
	/** Null when he does not count them. */
	left: z.number().nullable().default(null),
	/** When `left` was counted, doses after that are taken off. */
	leftAt: z.number().default(0),
	warnDays: z.number().default(7),
	alert: z.boolean().default(true),
	/** Contains ritonavir or cobicistat. */
	boosted: z.boolean().default(false),
	paused: z.boolean().default(false),
	/** Days before it are not missed ones. */
	since: z.number(),
});

/** What became of one that was due, or one that was taken in between. */
const doseSchema = z.object({
	kind: z.literal("dose"),
	medicine: z.string(),
	/** When it was due, null for one in between. */
	due: z.number().nullable(),
	state: z.enum(["taken", "skipped", "moved", "notNeeded"]),
	/** When it was taken, or the new time of a moved one. */
	at: z.number(),
	pills: z.number().default(1),
});

export const testNames = [
	"hiv",
	"syphilis",
	"gonorrhea",
	"chlamydia",
	"hepatitisB",
	"hepatitisC",
	"kidneys",
] as const;
export type TestName = (typeof testNames)[number];
export const testSites = ["throat", "ass", "pee"] as const;
export type TestSite = (typeof testSites)[number];
export const hasSites = (test: string): boolean =>
	test === "gonorrhea" || test === "chlamydia";

const resultSchema = z.object({
	/** One of `testNames`, or the id of one of his own. */
	test: z.string(),
	site: z.enum(testSites).nullable().default(null),
	result: z.enum(["waiting", "negative", "positive"]),
	/** "Undetectable" or a number, with an HIV treatment. */
	load: z.string().default(""),
});
export type TestResult = z.infer<typeof resultSchema>;

const testDaySchema = z.object({
	kind: z.literal("testDay"),
	day: z.number(),
	results: z.array(resultSchema),
	stage: z.enum(["primary", "secondary", "latent"]).nullable().default(null),
	symptomDays: z.number().default(0),
	/** Until when he should wait with sex, as his doctor said. */
	treatment: z.string().default(""),
	waitUntil: z.number().nullable().default(null),
	/** Ids of people and of meets without a name. */
	informed: z.array(z.string()).default([]),
});

/** Stays as a button for every later test day or vaccine. */
const own = {
	name: z.string(),
	/** No longer offered, but old results still need the name. */
	hidden: z.boolean().default(false),
};
const ownTestSchema = z.object({ kind: z.literal("ownTest"), ...own });
const ownVaccineSchema = z.object({ kind: z.literal("ownVaccine"), ...own });

const vaccineSchema = z.object({
	kind: z.literal("vaccine"),
	/** One of `vaccineNames`, or the id of one of his own. */
	vaccine: z.string(),
	doses: z.array(z.number()),
	next: z.number().nullable().default(null),
	remind: z.boolean().default(true),
});
export const vaccineNames = [
	"hepatitisA",
	"hepatitisB",
	"hpv",
	"mpox",
	"menB",
	"flu",
	"covid",
	"tetanus",
] as const;

/** Someone told him. */
const toldSchema = z.object({
	kind: z.literal("told"),
	person: z.string(),
	infection: z.string(),
	at: z.number(),
	sex: z.number().nullable(),
	done: z.boolean().default(false),
});

/** Bareback, noted by hand or by a meet, of which it has only the id. */
const sexSchema = z.object({
	kind: z.literal("sex"),
	at: z.number(),
	meet: z.string().nullable().default(null),
	/** Then it starts no clock. */
	condom: z.boolean().optional(),
});

/**
 * A meet that is still to come, so that reminders can be set while the meets
 * are locked. Who it is stays in the meets.
 */
const plannedSchema = z.object({
	kind: z.literal("planned"),
	at: z.number(),
	bareback: z.boolean(),
	/** The id of his medicine, null when he does not want it for this one. */
	prep: z.string().nullable().default(null),
	helper: z.string().nullable().default(null),
});

export const stepKinds = ["meal", "toilet", "rinse", "stop", "own"] as const;
const stepSchema = z.object({
	id: z.string(),
	kind: z.enum(stepKinds),
	/** Empty for the words of the app. */
	name: z.string().default(""),
	text: z.string().default(""),
	/** Minutes before the meet, or after the meal. */
	anchor: z.enum(["meet", "meal"]).default("meet"),
	from: z.number(),
	until: z.number().nullable().default(null),
	on: z.boolean().default(true),
	remind: z.boolean().default(true),
});
export type AssistantStep = z.infer<typeof stepSchema>;

export const defaultSteps: readonly AssistantStep[] = [
	stepSchema.parse({ id: "meal", kind: "meal", from: 180 }),
	stepSchema.parse({
		...{ id: "toilet", kind: "toilet", anchor: "meal" },
		...{ from: 30, until: 60 },
	}),
	stepSchema.parse({ id: "rinse", kind: "rinse", from: 90, until: 45 }),
	stepSchema.parse({ id: "stop", kind: "stop", from: 45 }),
];

const foodSchema = z.array(z.string()).nullable().default(null);
/** The bottoming assistant, everything of it can be changed. */
const assistantSchema = z.object({
	kind: z.literal("assistant"),
	on: z.boolean().default(false),
	/** Offers itself in a plan in which he bottoms. */
	ask: z.boolean().default(true),
	steps: z.array(stepSchema).default([...defaultSteps]),
	rinses: z.number().default(2),
	waitSeconds: z.number().default(450),
	/** In one day, whatever happens. */
	most: z.number().default(3),
	/** Of his own medicines, none as long as he does not want it. */
	useHelper: z.boolean().default(false),
	useStool: z.boolean().default(false),
	/** Minutes before the meet, null for with the meal. */
	stoolBefore: z.number().nullable().default(null),
	discreet: z.boolean().default(true),
	loud: z.boolean().default(false),
	/** Null for the lists of the app. */
	good: foodSchema,
	skip: foodSchema,
	fast: foodSchema,
});

export const looks = ["clear", "particles", "lot"] as const;
const rinseSchema = z.object({ at: z.number(), look: z.enum(looks) });
export type PrepRinse = z.infer<typeof rinseSchema>;

/** Getting ready for one meet, or for none that he planned. */
const prepSchema = z.object({
	kind: z.literal("prep"),
	at: z.number(),
	plan: z.string().nullable().default(null),
	/** Minutes that were added on the way. */
	later: z.number().default(0),
	/** Steps he does not want this time. */
	off: z.array(z.string()).default([]),
	/** When each was done. */
	done: z.record(z.string(), z.number()).default({}),
	rinses: z.array(rinseSchema).default([]),
	skipWait: z.boolean().default(false),
	/** "One more, only today" */
	extra: z.boolean().default(false),
	stopped: z.boolean().default(false),
});

export const healthLocks = ["tab", "app", "min1", "min5", "min15"] as const;

const settingsSchema = z.object({
	kind: z.literal("settings"),
	againMinutes: z.number().default(5),
	snoozeMinutes: z.number().default(10),
	alert: z.boolean().default(true),
	alertMinutes: z.number().default(30),
	lockedText: z.string().default(""),
	nameOnButton: z.boolean().default(true),
	doxyFirstHours: z.number().default(2),
	doxyMorning: z.number().default(9 * 60),
	doxyLastHours: z.number().default(6),
	testMonths: z.number().default(3),
	testRemindDays: z.number().default(7),
	helperHours: z.number().default(2),
	pepHint: z.boolean().default(false),
	marks: z.boolean().default(true),
	lockWhen: z.enum(healthLocks).default("app"),
	/** Where the daily times are meant, asked again in another time zone. */
	zone: z.string().nullable().default(null),
});

const itemSchema = z.discriminatedUnion("kind", [
	medicineSchema,
	doseSchema,
	testDaySchema,
	ownTestSchema,
	ownVaccineSchema,
	vaccineSchema,
	toldSchema,
	sexSchema,
	plannedSchema,
	settingsSchema,
	assistantSchema,
	prepSchema,
]);
export type HealthItem = z.infer<typeof itemSchema>;
export type HealthKind = HealthItem["kind"];
export type ItemOf<K extends HealthKind> = Extract<HealthItem, { kind: K }>;
export type Medicine = ItemOf<"medicine">;
export type Dose = ItemOf<"dose">;
export type TestDay = ItemOf<"testDay">;
export type Vaccine = ItemOf<"vaccine">;
export type Planned = ItemOf<"planned">;
export type Sex = ItemOf<"sex">;
export type Told = ItemOf<"told">;
export type HealthSettings = ItemOf<"settings">;
export type Assistant = ItemOf<"assistant">;
export type Prep = ItemOf<"prep">;
export type WithId<T> = T & { id: string };

/** Null once it was deleted, so that other devices hear of it. */
const keptSchema = z.object({ item: itemSchema.nullable(), at: z.number() });
type Kept = z.infer<typeof keptSchema>;

/**
 * One that a newer version wrote in a way this one does not know is kept as it
 * is, or saving here would delete it everywhere.
 */
const foreignSchema = z.looseObject({ at: z.number() });
export const healthSchema = z.record(
	z.string(),
	z.union([keptSchema, foreignSchema]),
);
export type Health = z.infer<typeof healthSchema>;

export const SETTINGS_ID = "settings";
export const defaultHealthSettings = settingsSchema.parse({
	kind: "settings",
});

export const ASSISTANT_ID = "assistant";
export const defaultAssistant = assistantSchema.parse({
	kind: "assistant",
});

const isKept = (entry: Health[string]): entry is Kept =>
	keptSchema.safeParse(entry).success;

export function listHealth<K extends HealthKind>(
	health: Health,
	kind: K,
): WithId<ItemOf<K>>[] {
	return Object.entries(health).flatMap(([id, entry]) =>
		"item" in entry && (entry as Kept).item?.kind === kind && isKept(entry)
			? [{ ...(entry.item as ItemOf<K>), id }]
			: [],
	);
}

export function healthSettings(health: Health): HealthSettings {
	const entry = health[SETTINGS_ID];
	return entry !== undefined &&
		isKept(entry) &&
		entry.item?.kind === "settings"
		? entry.item
		: defaultHealthSettings;
}

/** For each thing the later word counts. */
export function mergeHealth(ours: Health, theirs: Health): Health {
	const merged = { ...ours };
	for (const [id, entry] of Object.entries(theirs)) {
		const known = merged[id];
		if (known === undefined || entry.at > known.at) merged[id] = entry;
	}
	return merged;
}

/** The same dose on two devices is one entry, so it is not counted twice. */
export const doseId = (medicine: string, due: number): string =>
	`${medicine}@${due}`;

export function assistantOf(health: Health): Assistant {
	const entry = health[ASSISTANT_ID];
	return entry !== undefined &&
		isKept(entry) &&
		entry.item?.kind === "assistant"
		? entry.item
		: defaultAssistant;
}
