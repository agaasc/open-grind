import {
	preferencesSnapshot,
	setPreferences,
} from "#lib/app-data/preferences.svelte.ts";
import {
	onProfileLoad,
	type ProfileLoad,
} from "#lib/api/users/profile-loads.ts";
import { chatsWith } from "#lib/phones/phones.svelte.ts";
import { sameAccount, type SocialAccount, type Socials } from "./model";
import { accountsIn, officialAccounts } from "./networks";

const socials = (): Socials => preferencesSnapshot().socials ?? {};

export const accountsOf = (profileId: number): SocialAccount[] =>
	socials()[profileId]?.accounts ?? [];

type Owner = { profileId: number; name: string | null; photo: string | null };

let changes: Promise<unknown> = Promise.resolve();
/** One after another, as each writes the whole list. */
function change(...asked: Parameters<typeof write>): Promise<void> {
	const run = changes.then(() => write(...asked));
	changes = run.catch(() => undefined);
	return run;
}

async function write(
	{ profileId, name, photo }: Owner,
	next: (
		known: Pick<Socials[string], "accounts" | "declined">,
	) => Partial<Pick<Socials[string], "accounts" | "declined">>,
): Promise<void> {
	const known = socials()[profileId] ?? { accounts: [], declined: [] };
	const given = {
		...{ accounts: known.accounts, declined: known.declined },
		...next(known),
		...{ name, photo, at: Date.now() },
	};
	await setPreferences({ socials: { ...socials(), [profileId]: given } });
}

/** Puts one in place of another, or adds or takes one away with null. */
export const replaceAccount = (
	owner: Owner,
	{ old, next }: { old: SocialAccount | null; next: SocialAccount | null },
): Promise<void> =>
	change(owner, ({ accounts, declined }) => {
		const others = accounts.filter(
			(one) =>
				!(old && sameAccount(one, old)) &&
				!(next && sameAccount(one, next)),
		);
		const at = old === null ? -1 : accounts.indexOf(old);
		if (next !== null) others.splice(at < 0 ? others.length : at, 0, next);
		return {
			accounts: others,
			// Taken away or changed, so it does not come back by itself.
			declined:
				old === null || (next && sameAccount(old, next))
					? declined
					: [...declined, old],
		};
	});

/** All of someone at once, as his details have them. */
export const setAccounts = (
	owner: Owner,
	next: readonly SocialAccount[],
): Promise<void> =>
	change(owner, ({ accounts, declined }) => ({
		accounts: [...next],
		// Taken away or changed, so it does not come back by itself.
		declined: [
			...declined,
			...accounts.filter(
				(one) => !next.some((other) => sameAccount(one, other)),
			),
		],
	}));

export const declineAccount = (
	owner: Owner,
	account: SocialAccount,
): Promise<void> =>
	change(owner, ({ declined }) => ({ declined: [...declined, account] }));

/**
 * Keeps the accounts he shows on his own profile, for when he takes them down.
 * What was removed here before stays away.
 */
export async function keepOfficialAccounts({
	profileId,
	profile: { displayName: name, medias, socialNetworks },
}: ProfileLoad): Promise<void> {
	const shown = officialAccounts(socialNetworks);
	const isNew = (
		{ accounts, declined }: Pick<Socials[string], "accounts" | "declined">,
		one: SocialAccount,
	) => ![...accounts, ...declined].some((known) => sameAccount(known, one));
	const known = socials()[profileId] ?? { accounts: [], declined: [] };
	if (!shown.some((one) => isNew(known, one))) return;
	const photo = medias[0]?.mediaHash ?? null;
	await change({ profileId, name, photo }, (now) => ({
		accounts: [...now.accounts, ...shown.filter((one) => isNew(now, one))],
	}));
}

export const startKeepingAccounts = (ourProfileId: number): (() => void) =>
	onProfileLoad((load) => {
		if (load.profileId === ourProfileId) return;
		keepOfficialAccounts(load).catch((error: unknown) =>
			console.error(error),
		);
	});

/** What he gave in the chats that is not saved yet, the newest first. */
export function offeredBy({
	profileId,
	ourProfileId,
}: {
	profileId: number;
	ourProfileId: number;
}): SocialAccount[] {
	const { accounts = [], declined = [] } = socials()[profileId] ?? {};
	const known = [...accounts, ...declined];
	const offered: SocialAccount[] = [];
	const messages = chatsWith({ profileId, ourProfileId })
		.flatMap(({ messages: all }) => all)
		.sort((a, b) => b.at - a.at);
	for (const { mine, text } of messages) {
		if (mine || text === null) continue;
		for (const one of accountsIn(text))
			if (![...known, ...offered].some((it) => sameAccount(it, one)))
				offered.push(one);
	}
	return offered;
}
