import z from "zod";

import { isOld, upgrade } from "./upgrade.ts";
import {
	DONT_CARE,
	HIS_PLACE,
	I_BOTTOMED,
	I_TOPPED,
	LIKE,
	meaningOf,
	onceEach,
	VERSION,
	wishOfTag,
} from "./words.ts";

/** How far they got before a meet. A plan makes it "planned" by itself. */
export const steps = ["like", "talking", "both"] as const;
export type Step = (typeof steps)[number];

/** What he thinks of him after a meet. */
export const verdicts = ["regular", "again", "maybe", "never"] as const;
export type Verdict = (typeof verdicts)[number];

/** Who said no. */
export const noSayers = ["me", "him"] as const;
export type NoSayer = (typeof noSayers)[number];

export const noReasons = [
	"noReply",
	"politeNo",
	"ghosted",
	"notMyType",
	"other",
] as const;
export type NoReason = (typeof noReasons)[number];

export const noSchema = z.object({
	by: z.enum(noSayers),
	reason: z.enum(noReasons).nullable().default(null),
	at: z.number().nullable().default(null),
});
export type No = z.infer<typeof noSchema>;

/** Who he is to him, beside everything else. */
export const relations = [
	"partner",
	"dating",
	"ex",
	"friend",
	"acquaintance",
] as const;
export type Relation = (typeof relations)[number];

/** The one thing that stands for him on photos, in the order that counts. */
export const marks = ["planned", "never", "again", "met"] as const;
export type Mark = (typeof marks)[number];

const versionSchema = z.literal(VERSION).default(VERSION);
/** The earlier wording of a record, kept as it was. */
const beforeSchema = z.record(z.string(), z.unknown()).optional();

/** The photo or video itself lies in a file of its own, under the same id. */
export const personMediaSchema = z.object({
	id: z.string(),
	type: z.enum(["photo", "video"]),
	width: z.number().nullable().default(null),
	height: z.number().nullable().default(null),
	addedAt: z.number(),
});
export type PersonMedia = z.infer<typeof personMediaSchema>;

export const cockSizes = ["s", "m", "l", "xl", "xxl"] as const;
export const cockShapes = ["straight", "curved"] as const;
export const cockThicknesses = ["thin", "average", "thick"] as const;
export const looks = [
	"gorgeous",
	"veryHandsome",
	"handsome",
	"cute",
	"average",
	"belowAverage",
	"ugly",
] as const;

export const bodySchema = z.object({
	size: z.enum(cockSizes).nullable().default(null),
	shape: z.enum(cockShapes).nullable().default(null),
	thickness: z.enum(cockThicknesses).nullable().default(null),
	looks: z.enum(looks).nullable().default(null),
});
export type Body = z.infer<typeof bodySchema>;

/** What he found out someone likes, by the name of the tag. */
export const tasteKinds = ["likes", "dislikes"] as const;
export type Taste = (typeof tasteKinds)[number];
const tastesSchema = z.record(z.string(), z.enum(tasteKinds)).default({});
export type Tastes = z.infer<typeof tastesSchema>;

export const personSchema = z.object({
	kind: z.literal("person"),
	v: versionSchema,
	before: beforeSchema,
	id: z.string(),
	/** Null for someone who is not on Grindr or whose profile is unknown. */
	profileId: z.number().nullable(),
	name: z.string(),
	photo: z.string().nullable().default(null),
	/** The photo of his album that stands for him, before the Grindr one. */
	picture: z.string().nullable().default(null),
	step: z.enum(steps).nullable().default(null),
	stepAt: z.number().nullable().default(null),
	/** Marked as met without a meeting that says so. */
	met: z.boolean().default(false),
	metAt: z.number().nullable().default(null),
	verdict: z.enum(verdicts).nullable().default(null),
	no: noSchema.nullable().default(null),
	relation: z.enum(relations).nullable().default(null),
	note: z.string().default(""),
	phone: z.string().default(""),
	address: z.string().default(""),
	archived: z.boolean().default(false),
	body: bodySchema.prefault({}),
	tastes: tastesSchema,
	media: z.array(personMediaSchema).default([]),
	createdAt: z.number(),
	updatedAt: z.number(),
});
export type Person = z.infer<typeof personSchema>;

export const protections = ["condom", "none", "notNeeded"] as const;
export const protectionSchema = z.enum(protections);
export type MeetingProtection = z.infer<typeof protectionSchema>;

/** What a meeting was: a date, sex or both, or just a hi. */
export const meetingKinds = ["sex", "date", "hi"] as const;
export type MeetingKind = (typeof meetingKinds)[number];

export const MAX_STARS = 5;

export const meetingSchema = z.object({
	kind: z.literal("meeting"),
	v: versionSchema,
	before: beforeSchema,
	id: z.string(),
	what: z.array(z.enum(meetingKinds)).default(["sex"]),
	at: z.number(),
	people: z.array(z.string()),
	/** People at a group meeting whom he cannot name. */
	unknownPeople: z.int().min(0).default(0),
	protection: protectionSchema.nullable().default(null),
	/** 0 while it is not rated. */
	stars: z.int().min(0).max(MAX_STARS).default(0),
	did: z.array(z.string()).default([]),
	place: z.string().default(""),
	address: z.string().default(""),
	note: z.string().default(""),
	createdAt: z.number(),
	updatedAt: z.number(),
});
export type Meeting = z.infer<typeof meetingSchema>;

/** To say hi is not to have met. */
export const isMeet = ({ what }: Pick<Meeting, "what">): boolean =>
	!what.includes("hi");

/** How exactly it is known when they meet. */
export const planTimes = ["time", "day", "weekend", "open"] as const;
export type PlanTime = (typeof planTimes)[number];

/** How long before a meet the phone reminds him. */
export const remindTimes = ["30", "60", "120", "morning"] as const;
export type RemindTime = (typeof remindTimes)[number];

export const planOutcomes = [
	"met",
	"heCancelled",
	"noShow",
	"iCancelled",
] as const;
export type PlanOutcome = (typeof planOutcomes)[number];

export const roles = ["bottom", "vers", "top"] as const;
export type Role = (typeof roles)[number];

export const planSchema = z.object({
	kind: z.literal("plan"),
	v: versionSchema,
	id: z.string(),
	people: z.array(z.string()),
	unknownPeople: z.int().min(0).default(0),
	/** The start of the day for "day" and "weekend", null for "open". */
	at: z.number().nullable().default(null),
	time: z.enum(planTimes).default("open"),
	/** When he leaves again, for several days with him. Null for one meet. */
	until: z.number().nullable().default(null),
	/** On the mornings of such days it asks what there is to log. */
	askToLog: z.boolean().default(true),
	/** What he himself is in it, null when he did not say. */
	role: z.enum(roles).nullable().default(null),
	/** The bottoming assistant gets him ready. */
	assist: z.boolean().default(false),
	/** For all of these days, 0 while they are not rated. */
	stars: z.int().min(0).max(MAX_STARS).default(0),
	place: z.string().default(""),
	address: z.string().default(""),
	agreed: z.array(z.string()).default([]),
	note: z.string().default(""),
	remind: z.boolean().default(true),
	/** Null for what the settings say. */
	remindBefore: z.enum(remindTimes).nullable().default(null),
	remindText: z.string().nullable().default(null),
	/** Null while it is still to come, or nobody said what became of it. */
	outcome: z.enum(planOutcomes).nullable().default(null),
	createdAt: z.number(),
	updatedAt: z.number(),
});
export type Plan = z.infer<typeof planSchema>;

export const DEFAULT_TAG_GROUPS = [
	{
		name: "Action",
		tags: [I_BOTTOMED, I_TOPPED, "Hand job", "Oral", "Rim"],
	},
	{
		name: "Intimacy",
		tags: ["Cuddle", "Kiss", "Making out", "Massage", "Stay over"],
	},
	{
		name: "Kink",
		tags: [
			"Armpits",
			"Bondage",
			"Dom",
			"Edging",
			"Feet",
			"Fisting",
			"Group",
			"Sub",
			"Toys",
		],
	},
	{ name: "Substance", tags: ["Alcohol", "Poppers"] },
];
export const DEFAULT_PLACES = [
	"My place",
	HIS_PLACE,
	"Hotel",
	"Outdoors",
	"Other",
];

export const DEFAULT_DATE_TAGS = [
	...["Coffee", "Drinks", "Dinner", "Walk", "Movie", "Party"],
];
export const DEFAULT_HI_PLACES = ["Gym", "Bar", "Street", "Event"];

export const DEFAULT_TASTES = [
	...["Armpits", "Bareback", "Bondage", "Cuddling", "Dom", "Edging"],
	...["Feet", "Fisting", "Group", "Kissing", "Massage", "Oral"],
	...["Rimming", "Sub", "Toys"],
];

/** Leaves out what does not belong to what it was. */
export function forKind<
	Of extends Pick<Meeting, "what" | "protection" | "stars" | "did">,
>(meeting: Of): Of {
	if (!isMeet(meeting))
		return {
			...meeting,
			...{ what: ["hi"], protection: null, stars: 0, did: [] },
		};
	return meeting.what.includes("sex")
		? meeting
		: { ...meeting, protection: null };
}

/** When the Meets tab locks itself again. */
export const lockTimes = [
	"tab",
	"app",
	"min1",
	"min5",
	"min15",
	"shake",
] as const;
export type LockWhen = (typeof lockTimes)[number];

export const MOST_WEEKS = 26;

export const settingsSchema = z.object({
	kind: z.literal("settings"),
	v: versionSchema,
	before: beforeSchema,
	showOnProfiles: z.boolean().default(true),
	showInGrid: z.boolean().default(true),
	showInChats: z.boolean().default(true),
	confirmOnReturn: z.boolean().default(false),
	lockWhen: z.enum(lockTimes).default("app").catch("app"),
	remind: z.boolean().default(true),
	remindBefore: z.enum(remindTimes).default("60").catch("60"),
	/** Says his own words, and nothing of who it is. */
	remindOwnText: z.boolean().default(false),
	remindText: z.string().default(""),
	askIfMet: z.boolean().default(true),
	/** After so many weeks someone to meet again counts as missing. */
	notMetWeeks: z.int().min(1).max(MOST_WEEKS).default(4).catch(4),
	/** Closing the app turns it off. */
	enhancedSecurity: z.boolean().default(false),
	shakeToHide: z.boolean().default(true),
	coverInSwitcher: z.boolean().default(true),
	allowPasscode: z.boolean().default(true),
	currentBiometricsOnly: z.boolean().default(true),
	codeSavedAt: z.number().nullable().default(null),
	startProtection: protectionSchema.nullable().default(null),
	startPlace: z.string().default(""),
	tagGroups: z
		.array(z.object({ name: z.string(), tags: z.array(z.string()) }))
		.default(DEFAULT_TAG_GROUPS),
	places: z.array(z.string()).default(DEFAULT_PLACES),
	dateTags: z.array(z.string()).default(DEFAULT_DATE_TAGS),
	hiPlaces: z.array(z.string()).default(DEFAULT_HI_PLACES),
	tastes: z.array(z.string()).default(DEFAULT_TASTES),
	/** What he is into, by what it is. See `wishes.ts`. */
	wishes: z.record(z.string(), z.int().min(0).max(4)).default({}),
	/** The farthest he would go. */
	wishKm: z.number().positive().default(5),
	/** Whom each account had blocked at the last look, to see who is new. */
	blocks: z.record(z.string(), z.array(z.number())).default({}),
	/** When the records of an earlier version were last backed up. */
	upgradedAt: z.number().nullable().default(null),
	updatedAt: z.number().default(0),
});
export type PrivateSettings = z.infer<typeof settingsSchema>;

export const defaultSettings = (): PrivateSettings =>
	settingsSchema.parse({ kind: "settings" });

const recordSchema = z.discriminatedUnion("kind", [
	personSchema,
	meetingSchema,
	planSchema,
	settingsSchema,
]);
export type PrivateRecord = z.infer<typeof recordSchema>;

/** Whether he likes this tag himself, one of Grindr or his own. */
export const isLiked = (
	{ wishes }: Pick<PrivateSettings, "wishes">,
	tag: string,
): boolean => (wishes[wishOfTag(tag)] ?? DONT_CARE) >= LIKE;

/** Those of the tags that he likes himself. */
export const likedTags = (
	settings: Pick<PrivateSettings, "tastes" | "wishes">,
): string[] => settings.tastes.filter((tag) => isLiked(settings, tag));

export type PrivateRecords = {
	people: Person[];
	meetings: Meeting[];
	plans: Plan[];
	settings: PrivateSettings;
	/** Those that were still of an earlier version, as they are now. */
	upgraded: PrivateRecord[];
};

/** Each tag once in the settings, and everywhere by the same name. */
function withTagsOnce(read: PrivateRecords): PrivateRecords {
	const { settings } = read;
	const seen = new Set<string>();
	const tagGroups = settings.tagGroups.flatMap(({ name, tags }) => {
		const left = onceEach(tags).filter((tag) => !seen.has(meaningOf(tag)));
		for (const tag of left) seen.add(meaningOf(tag));
		return left.length === 0 && tags.length > 0
			? []
			: [{ name, tags: left }];
	});
	const dateTags = onceEach(settings.dateTags);
	const tastes = onceEach(settings.tastes);
	const namesOf = (tags: readonly string[]) => {
		const names = new Map(tags.map((tag) => [meaningOf(tag), tag]));
		return (tag: string) =>
			tags.includes(tag) ? tag : (names.get(meaningOf(tag)) ?? tag);
	};
	const didName = namesOf([
		...dateTags,
		...tagGroups.flatMap(({ tags }) => tags),
	]);
	const tasteName = namesOf(tastes);
	return {
		...read,
		settings: { ...settings, tagGroups, dateTags, tastes },
		meetings: read.meetings.map((meeting) => ({
			...meeting,
			did: onceEach(meeting.did.map(didName)),
		})),
		plans: read.plans.map((plan) => ({
			...plan,
			agreed: onceEach(plan.agreed),
		})),
		people: read.people.map((person) => ({
			...person,
			tastes: Object.fromEntries(
				Object.entries(person.tastes).map(([tag, taste]) => [
					tasteName(tag),
					taste,
				]),
			),
		})),
	};
}

export function readPrivateRecords(records: unknown): PrivateRecords {
	const read: PrivateRecords = {
		people: [],
		meetings: [],
		plans: [],
		settings: defaultSettings(),
		upgraded: [],
	};
	if (!Array.isArray(records)) return read;
	for (const record of records) {
		const old = isOld(record);
		const parsed = recordSchema.safeParse(old ? upgrade(record) : record);
		if (!parsed.success) {
			console.error("A private record could not be read");
			continue;
		}
		if (old) read.upgraded.push(parsed.data);
		switch (parsed.data.kind) {
			case "person":
				read.people.push(parsed.data);
				break;
			case "meeting":
				read.meetings.push(parsed.data);
				break;
			case "plan":
				read.plans.push(parsed.data);
				break;
			case "settings":
				read.settings = parsed.data;
				break;
		}
	}
	return withTagsOnce(read);
}

export function recordKey(record: PrivateRecord): string {
	return record.kind === "settings"
		? "settings"
		: `${record.kind}:${record.id}`;
}

/** Null when none of them is rated. */
export function averageStars(meetings: readonly Meeting[]): number | null {
	const rated = meetings.filter(({ stars }) => stars > 0);
	if (rated.length === 0) return null;
	return rated.reduce((sum, { stars }) => sum + stars, 0) / rated.length;
}
