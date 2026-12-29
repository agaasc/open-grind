import { extra } from "#lib/extras/extras.svelte.ts";
import {
	preferencesSnapshot,
	setPreferences,
} from "#lib/app-data/preferences.svelte.ts";
import type { Profile } from "#lib/model/users/profiles.ts";
import { chatsWith } from "#lib/phones/phones.svelte.ts";
import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
import { fold } from "#lib/search/match.ts";
import {
	type FoundName,
	nameInChat,
	nameInProfile,
	namesInNote,
} from "./find-name";
import {
	applyChanges,
	type DetailChanges,
	type Details,
	type OwnDetails,
	withPassed,
} from "./model";

const details = (): Details => preferencesSnapshot().details ?? {};

/** Only for showing: what is written goes on from all there is. */
const shownOf = (profileId: number): OwnDetails["given"] =>
	extra("details") ? known(profileId).given : {};

export type Owner = {
	profileId: number;
	/** As Grindr has him. */
	name: string | null;
	photo: string | null;
};

const NONE: OwnDetails = {
	...{ given: {}, at: {}, declined: [] },
	...{ name: null, photo: null },
};

const known = (profileId: number): OwnDetails => details()[profileId] ?? NONE;

/** The name we gave him ourselves. */
export const ownNameOf = (
	profileId: number | null | undefined,
): string | null =>
	profileId === null || profileId === undefined
		? null
		: (shownOf(profileId).displayName ?? null);

export const givenTo = (
	profileId: number | null | undefined,
): OwnDetails["given"] =>
	profileId === null || profileId === undefined ? {} : shownOf(profileId);

/** His profile with what we know, all but the name and the picture. */
export function withDetails(profile: Profile): Profile {
	const {
		displayName: _name,
		picture: _picture,
		...given
	} = givenTo(profile.profileId);
	void [_name, _picture];
	return Object.keys(given).length === 0
		? profile
		: ({ ...profile, ...given } as Profile);
}

/** What the journal calls him, only while its marks show. */
const journalNameOf = (profileId: number | null | undefined): string | null =>
	(typeof profileId === "number" &&
		privateHistory.open &&
		privateHistory.person(profileId)?.name) ||
	null;

/** What to call him: ours, the one on Grindr, or else that of the journal. */
export const nameFor = (
	profileId: number | null | undefined,
	onGrindr: string | null | undefined,
): string | null =>
	ownNameOf(profileId) ?? (onGrindr || journalNameOf(profileId));

/** The name on Grindr, only when ours stands in its place. */
export const nameBehind = (
	profileId: number | null | undefined,
	onGrindr: string | null | undefined,
): string | null => {
	const own = ownNameOf(profileId);
	return own === null || own === onGrindr ? null : onGrindr || null;
};

let changes: Promise<unknown> = Promise.resolve();
/** One after another, as each writes the whole list. */
function change(
	owners: readonly Owner[],
	next: (known: OwnDetails, owner: Owner) => Partial<OwnDetails>,
): Promise<void> {
	const run = changes.then(async () => {
		const changed = Object.fromEntries(
			owners.map((owner) => {
				const { profileId, name, photo } = owner;
				const before = known(profileId);
				return [
					profileId,
					{ ...before, ...next(before, owner), name, photo },
				];
			}),
		);
		await setPreferences({ details: { ...details(), ...changed } });
	});
	changes = run.catch(() => undefined);
	return run;
}

export const giveDetails = (
	owner: Owner,
	given: DetailChanges,
): Promise<void> =>
	change([owner], (before) =>
		applyChanges({ known: before, changes: given, now: Date.now() }),
	);

export type GivenTo = { owner: Owner; changes: DetailChanges };

/** Several people in one go. */
export const giveToAll = (list: readonly GivenTo[]): Promise<void> => {
	const wanted = new Map(
		list.map(({ owner, changes: all }) => [owner.profileId, all]),
	);
	return change(
		list.map(({ owner }) => owner),
		(before, { profileId }) =>
			applyChanges({
				known: before,
				changes: wanted.get(profileId) ?? {},
				now: Date.now(),
			}),
	);
};

export const giveNames = (
	named: readonly { owner: Owner; name: string }[],
): Promise<void> =>
	change(
		named.map(({ owner }) => owner),
		(before, { profileId }) => {
			const name = named.find(
				({ owner }) => owner.profileId === profileId,
			);
			return applyChanges({
				known: before,
				changes: { displayName: name?.name },
				now: Date.now(),
			});
		},
	);

/** Not to be offered again. */
export const declineName = (owner: Owner, name: string): Promise<void> =>
	change([owner], ({ declined }) => ({ declined: [...declined, name] }));

/** What we gave him, when, and what is not to be offered again. */
export const noted = (
	profileId: number,
): Pick<OwnDetails, "given" | "at" | "passed"> => known(profileId);

export const passOver = (owner: Owner, ids: readonly string[]): Promise<void> =>
	change([owner], ({ passed = [] }) => withPassed([...passed, ...ids]));

const same = (one: string, other: string | null) =>
	other !== null && fold(one) === fold(other);

export const wasDeclined = (profileId: number, name: string): boolean =>
	known(profileId).declined.some((one) => same(name, one));

/** Whether a found name says something new. */
export const isNewName = (
	{ profileId, name: onGrindr }: Pick<Owner, "profileId" | "name">,
	name: string,
): boolean => !same(name, onGrindr) && !wasDeclined(profileId, name);

export type OfferedName = { name: string; from: "note" | "profile" | "chat" };

/** A name to offer on his profile, null when he has one or none was found. */
export function offeredName({
	owner,
	ourProfileId,
	note,
	about,
}: {
	owner: Pick<Owner, "profileId" | "name">;
	ourProfileId: number;
	note: string | null;
	/** His own text. */
	about: string | null;
}): OfferedName | null {
	const { profileId } = owner;
	if (ownNameOf(profileId) !== null) return null;
	const inNote = namesInNote(note ?? "").find(({ sure }) => sure);
	if (inNote !== undefined && isNewName(owner, inNote.name))
		return { name: inNote.name, from: "note" };
	const onProfile = nameInProfile({ displayName: owner.name, about });
	if (onProfile?.sure && isNewName(owner, onProfile.name))
		return { name: onProfile.name, from: "profile" };
	const written = nameFromChat({ profileId, ourProfileId });
	return written !== null && isNewName(owner, written)
		? { name: written, from: "chat" }
		: null;
}

export const nameFromChat = (who: {
	profileId: number;
	ourProfileId: number;
}): string | null =>
	nameInChat(chatsWith(who).flatMap(({ messages }) => messages));

/** All he could be called, from the note, his profile and the chat. */
export function possibleNames({
	note,
	onProfile,
	written,
}: {
	note: string;
	onProfile: FoundName | null;
	written: string | null;
}): FoundName[] {
	const names = namesInNote(note);
	const isNew = (told: string) => !names.some(({ name }) => same(name, told));
	if (written !== null && isNew(written))
		names.unshift({ name: written, sure: true });
	// Our own note knows better than what he shows to everyone.
	if (onProfile !== null && isNew(onProfile.name)) names.push(onProfile);
	return names;
}
