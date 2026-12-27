import { type PlainMessageKey, t } from "#lib/i18n/index.ts";
import type {
	MeetingType,
	Body,
	Doer,
	MeetingProtection,
	PersonStatus,
	Relation,
} from "./model";
import type { GoneProfile } from "./linked-profile";
import { PrivateHistoryError } from "./store";

export const statusNames = {
	met: "added.private.status.met",
	prospective: "added.private.status.prospective",
	dating: "added.private.status.dating",
	notForMe: "added.private.status.notForMe",
	notIntoMe: "added.private.status.notIntoMe",
} as const satisfies Record<PersonStatus, PlainMessageKey>;

export const relationNames = {
	partner: "added.private.relation.partner",
	ex: "added.private.relation.ex",
	friend: "added.private.relation.friend",
	acquaintance: "added.private.relation.acquaintance",
} as const satisfies Record<Relation, PlainMessageKey>;

export const markNames = { ...statusNames, ...relationNames };

/** Why Grindr shows a linked profile no longer. */
export const goneNames = {
	us: "added.private.people.goneUs",
	them: "added.private.people.goneThem",
	nobody: "added.private.people.gone",
} as const satisfies Record<GoneProfile, PlainMessageKey>;

export const typeNames = {
	hookup: "added.private.type.hookup",
	date: "added.private.type.date",
	hi: "added.private.type.hi",
} as const satisfies Record<MeetingType, PlainMessageKey>;

export const typePlurals = {
	hookup: "added.private.type.hookups",
	date: "added.private.type.dates",
	hi: "added.private.type.his",
} as const satisfies Record<MeetingType, PlainMessageKey>;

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

/** “They” once several others were there. */
export const doerNames = (several: boolean): Record<Doer, PlainMessageKey> => ({
	me: "added.private.did.me",
	him: several ? "added.private.did.them" : "added.private.did.him",
	both: "added.private.did.both",
});

export const markColors: Record<PersonStatus | Relation, string> = {
	partner: "text-rose-400",
	ex: "text-stone-400",
	friend: "text-teal-300",
	acquaintance: "text-indigo-300",
	met: "text-green-400",
	prospective: "text-sky-400",
	dating: "text-pink-400",
	notForMe: "text-orange-400",
	notIntoMe: "text-violet-300",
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
