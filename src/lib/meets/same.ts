import { sameNumber } from "#lib/phones/number.ts";
import type { Person } from "#lib/private-history/model.ts";
import { sameAccount, type SocialAccount } from "#lib/socials/model.ts";

export type Reach = {
	numbers: readonly string[];
	accounts: readonly SocialAccount[];
};

/** Someone he knows already with the same number or account, or null. */
export function samePerson(
	{ numbers, accounts }: Reach,
	others: Iterable<{ person: Person } & Reach>,
): Person | null {
	if (numbers.length + accounts.length === 0) return null;
	for (const other of others)
		if (
			other.numbers.some((one) =>
				numbers.some((number) => sameNumber(one, number)),
			) ||
			other.accounts.some((one) =>
				accounts.some((account) => sameAccount(one, account)),
			)
		)
			return other.person;
	return null;
}
