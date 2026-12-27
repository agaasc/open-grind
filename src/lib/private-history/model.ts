import z from "zod";

/** A plain Grindr favorite has no status, so it leaves no trace in here. */
export const personStatuses = [
	"met",
	"prospective",
	"dating",
	"notForMe",
	"notIntoMe",
] as const;
export const personStatusSchema = z.enum(personStatuses);
export type PersonStatus = z.infer<typeof personStatusSchema>;

/** Who he is to him, beside any status. */
export const relations = ["partner", "ex", "friend", "acquaintance"] as const;
export type Relation = (typeof relations)[number];

export const statusReasons = [
	"noReply",
	"politeNo",
	"ghosted",
	"notMyType",
	"other",
] as const;
export const statusReasonSchema = z.enum(statusReasons);
export type StatusReason = z.infer<typeof statusReasonSchema>;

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
	id: z.string(),
	/** Null for someone who is not on Grindr or whose profile is unknown. */
	profileId: z.number().nullable(),
	name: z.string(),
	photo: z.string().nullable().default(null),
	/** The photo of his album that stands for him, before the Grindr one. */
	picture: z.string().nullable().default(null),
	status: personStatusSchema.nullable().default(null),
	relation: z.enum(relations).nullable().default(null),
	statusAt: z.number().nullable().default(null),
	reason: statusReasonSchema.nullable().default(null),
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

export const doers = ["me", "him", "both"] as const;
export type Doer = (typeof doers)[number];

/** What a meeting was. Only a hookup has protection and sexual details. */
export const meetingTypes = ["hookup", "date", "hi"] as const;
export type MeetingType = (typeof meetingTypes)[number];

const tagsSchema = z.array(z.string()).default([]);

export const MAX_STARS = 5;

export const meetingSchema = z.object({
	kind: z.literal("meeting"),
	id: z.string(),
	/** All of them were hookups before there was a choice. */
	type: z.enum(meetingTypes).default("hookup"),
	at: z.number(),
	people: z.array(z.string()),
	/** People at a group meeting whom he cannot name. */
	unknownPeople: z.int().min(0).default(0),
	protection: protectionSchema.nullable().default(null),
	/** 0 while it is not rated. */
	stars: z.int().min(0).max(MAX_STARS).default(0),
	did: z.object({ me: tagsSchema, him: tagsSchema, both: tagsSchema }),
	place: z.string().default(""),
	address: z.string().default(""),
	note: z.string().default(""),
	createdAt: z.number(),
	updatedAt: z.number(),
});
export type Meeting = z.infer<typeof meetingSchema>;

export const DEFAULT_TAG_GROUPS = [
	{
		name: "Action",
		tags: ["Bottoming", "Hand job", "Oral", "Rim", "Topping"],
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
	"Their place",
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

/** Leaves out what does not belong to its type. */
export function forType<
	Of extends Pick<Meeting, "type" | "protection" | "stars" | "did">,
>(meeting: Of): Of {
	switch (meeting.type) {
		case "hookup":
			return meeting;
		case "date":
			return {
				...meeting,
				protection: null,
				did: { me: [], him: [], both: meeting.did.both },
			};
		case "hi":
			return {
				...meeting,
				...{ protection: null, stars: 0 },
				did: { me: [], him: [], both: [] },
			};
	}
}

export const settingsSchema = z.object({
	kind: z.literal("settings"),
	showOnProfiles: z.boolean().default(true),
	showInGrid: z.boolean().default(true),
	showInChats: z.boolean().default(true),
	confirmOnReturn: z.boolean().default(false),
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
	/** Those of the tastes that are his own kinks. */
	myKinks: z.array(z.string()).default([]),
	/** Whom each account had blocked at the last look, to see who is new. */
	blocks: z.record(z.string(), z.array(z.number())).default({}),
	updatedAt: z.number().default(0),
});
export type PrivateSettings = z.infer<typeof settingsSchema>;

export const defaultSettings = (): PrivateSettings =>
	settingsSchema.parse({ kind: "settings" });

const recordSchema = z.discriminatedUnion("kind", [
	personSchema,
	meetingSchema,
	settingsSchema,
]);
export type PrivateRecord = z.infer<typeof recordSchema>;

export type PrivateRecords = {
	people: Person[];
	meetings: Meeting[];
	settings: PrivateSettings;
};

export function readPrivateRecords(records: unknown): PrivateRecords {
	const read: PrivateRecords = {
		people: [],
		meetings: [],
		settings: defaultSettings(),
	};
	if (!Array.isArray(records)) return read;
	for (const record of records) {
		const parsed = recordSchema.safeParse(record);
		if (!parsed.success) {
			console.error("A private record could not be read");
			continue;
		}
		switch (parsed.data.kind) {
			case "person":
				read.people.push(parsed.data);
				break;
			case "meeting":
				read.meetings.push(parsed.data);
				break;
			case "settings":
				read.settings = parsed.data;
				break;
		}
	}
	return read;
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
