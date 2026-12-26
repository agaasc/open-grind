import {
	preferencesSnapshot,
	setPreferences,
} from "#lib/app-data/preferences.svelte.ts";
import { chatsWith } from "#lib/phones/phones.svelte.ts";
import { sameAccount, type SocialAccount, type Socials } from "./model";
import { accountsIn } from "./networks";

const socials = (): Socials => preferencesSnapshot().socials ?? {};

export const accountsOf = (profileId: number): SocialAccount[] =>
	socials()[profileId]?.accounts ?? [];

type Owner = { profileId: number; name: string | null; photo: string | null };

async function change(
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
			// Taken away, so what is in the chat is not offered again.
			declined:
				old === null || next !== null ? declined : [...declined, old],
		};
	});

export const declineAccount = (
	owner: Owner,
	account: SocialAccount,
): Promise<void> =>
	change(owner, ({ declined }) => ({ declined: [...declined, account] }));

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
