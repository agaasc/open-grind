import {
	type Network,
	NETWORKS,
	type SocialAccount,
} from "#lib/socials/model.ts";
import { byNumber, isComplete, readHandle } from "#lib/socials/networks.ts";
import { showNumber } from "#lib/phones/number.ts";

export type AccountRow = { network: Network; typed: string | null };

/** The three of a profile on Grindr come first, as in the own profile. */
const ORDER: readonly Network[] = [
	...(["instagram", "x", "facebook"] as const),
	...NETWORKS.filter((one) => !["instagram", "x", "facebook"].includes(one)),
];

/** A place for each network, and more where someone has several. */
export const rowsOf = (accounts: readonly SocialAccount[]): AccountRow[] =>
	ORDER.flatMap((network): AccountRow[] => {
		const his = accounts.filter((one) => one.network === network);
		return his.length === 0
			? [{ network, typed: null }]
			: his.map(({ handle }) => ({
					network,
					typed: byNumber(network) ? showNumber(handle) : handle,
				}));
	});

function read({ network, typed }: AccountRow): SocialAccount | null {
	if (typed === null) return null;
	const handle = readHandle({ network, typed });
	if (handle === null) return null;
	const account = { network, handle };
	return isComplete(account) ? account : null;
}

export const isWrong = (row: AccountRow): boolean =>
	row.typed !== null && read(row) === null;

export const accountsIn = (rows: readonly AccountRow[]): SocialAccount[] =>
	rows.flatMap((row) => read(row) ?? []);
