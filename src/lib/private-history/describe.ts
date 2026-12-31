import { type PlainMessageKey, t } from "#lib/i18n/index.ts";
import type {
	Body,
	Mark,
	MeetingKind,
	MeetingProtection,
	NoReason,
	NoSayer,
	Relation,
	RemindTime,
	Step,
	Verdict,
} from "./model";
import type { GoneProfile } from "./linked-profile";
import { PrivateHistoryError } from "./store";

export const stepNames = {
	like: "added.private.step.like",
	talking: "added.private.step.talking",
	both: "added.private.step.both",
} as const satisfies Record<Step, PlainMessageKey>;

export const verdictNames = {
	regular: "added.private.verdict.regular",
	again: "added.private.verdict.again",
	maybe: "added.private.verdict.maybe",
	never: "added.private.verdict.never",
} as const satisfies Record<Verdict, PlainMessageKey>;

export const noNames = {
	me: "added.private.no.me",
	him: "added.private.no.him",
} as const satisfies Record<NoSayer, PlainMessageKey>;

export const reasonNames = {
	noReply: "added.private.reason.noReply",
	politeNo: "added.private.reason.politeNo",
	ghosted: "added.private.reason.ghosted",
	notMyType: "added.private.reason.notMyType",
	other: "added.private.reason.other",
} as const satisfies Record<NoReason, PlainMessageKey>;

export const relationNames = {
	partner: "added.private.relation.partner",
	dating: "added.private.relation.dating",
	ex: "added.private.relation.ex",
	friend: "added.private.relation.friend",
	acquaintance: "added.private.relation.acquaintance",
} as const satisfies Record<Relation, PlainMessageKey>;

export const remindNames = {
	"30": "added.meets.remind.me.t30",
	"60": "added.meets.remind.me.t60",
	"120": "added.meets.remind.me.t120",
	morning: "added.meets.remind.me.tmorning",
} as const satisfies Record<RemindTime, PlainMessageKey>;

export const remindTimeNames = {
	"30": "added.meets.remind.time.t30",
	"60": "added.meets.remind.time.t60",
	"120": "added.meets.remind.time.t120",
	morning: "added.meets.remind.time.tmorning",
} as const satisfies Record<RemindTime, PlainMessageKey>;

export const markNames = {
	planned: "added.private.mark.planned",
	met: "added.private.mark.met",
	again: "added.private.mark.again",
	never: "added.private.mark.never",
} as const satisfies Record<Mark, PlainMessageKey>;

/** Why Grindr shows a linked profile no longer. */
export const goneNames = {
	us: "added.private.people.goneUs",
	them: "added.private.people.goneThem",
	nobody: "added.private.people.gone",
} as const satisfies Record<GoneProfile, PlainMessageKey>;

export const kindNames = {
	sex: "added.private.type.sex",
	date: "added.private.type.date",
	hi: "added.private.type.hi",
} as const satisfies Record<MeetingKind, PlainMessageKey>;

export const bodyNames = {
	size: {
		s: "added.private.body.sizes.s",
		m: "added.private.body.sizes.m",
		l: "added.private.body.sizes.l",
		xl: "added.private.body.sizes.xl",
		xxl: "added.private.body.sizes.xxl",
	},
	shape: {
		straight: "added.private.body.shapes.straight",
		curved: "added.private.body.shapes.curved",
	},
	thickness: {
		thin: "added.private.body.thicknesses.thin",
		average: "added.private.body.thicknesses.average",
		thick: "added.private.body.thicknesses.thick",
	},
	looks: {
		gorgeous: "added.private.body.look.gorgeous",
		veryHandsome: "added.private.body.look.veryHandsome",
		handsome: "added.private.body.look.handsome",
		cute: "added.private.body.look.cute",
		average: "added.private.body.look.average",
		belowAverage: "added.private.body.look.belowAverage",
		ugly: "added.private.body.look.ugly",
	},
} as const satisfies {
	[Part in keyof Body]: Record<NonNullable<Body[Part]>, PlainMessageKey>;
};

/** What is known, in a few words, such as “XL, Curved, Handsome”. */
export function describeBody(body: Body): string {
	const { size, shape, thickness, looks } = body;
	return [
		size && t(bodyNames.size[size]),
		shape && t(bodyNames.shape[shape]),
		thickness && t(bodyNames.thickness[thickness]),
		looks && t(bodyNames.looks[looks]),
	]
		.filter((part) => part !== null)
		.join(", ");
}

export const protectionNames = {
	condom: "added.private.protection.condom",
	none: "added.private.protection.none",
	notNeeded: "added.private.protection.notNeeded",
} as const satisfies Record<MeetingProtection, PlainMessageKey>;

export const markColors: Record<Mark, string> = {
	planned: "text-sky-400",
	met: "text-green-400",
	again: "text-pink-400",
	never: "text-orange-400",
};

export function describePrivateError(error: unknown): string {
	if (!(error instanceof PrivateHistoryError)) {
		return t("added.private.errors.failed");
	}
	switch (error.kind) {
		case "cancelled":
			return t("added.private.errors.cancelled");
		case "noDeviceLock":
			return t("added.private.errors.noDeviceLock");
		case "keyLost":
			return t("added.private.errors.keyLost");
		case "wrongCode":
			return t("added.private.errors.wrongCode");
		case "notMedia":
			return t("added.private.errors.notMedia");
		case "tooLarge":
			return t("added.private.errors.tooLarge");
		case "noPhotos":
		case "notArchive":
		case "otherKey":
		case "noFolder":
		case "noCamera":
		case "alreadySetUp":
		case "notSetUp":
		case "locked":
		case "failed":
			return t("added.private.errors.failed");
	}
}
