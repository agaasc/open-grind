import { extra } from "#lib/extras/extras.svelte.ts";
import { chatCache } from "#lib/chat-cache/chat-cache.svelte.ts";
import type { CachedChat } from "#lib/chat-cache/model.ts";
import { type OldAccount, oldChats } from "#lib/old-chats/old-chats.svelte.ts";

/** Who wrote something with one person. A reaction alone does not count. */
type Wrote = { we: boolean; he: boolean };

/** A chat gets another list with every change, so each is read only once. */
const readBefore = new WeakMap<CachedChat["messages"], Wrote>();

function whoWroteIn(messages: CachedChat["messages"]): Wrote {
	const known = readBefore.get(messages);
	if (known !== undefined) return known;
	const wrote = (mine: boolean) =>
		messages.some((one) => one.mine === mine && !one.reaction);
	const found = { we: wrote(true), he: wrote(false) };
	readBefore.set(messages, found);
	return found;
}

function whoWrote(
	chats: readonly CachedChat[],
	before: ReadonlyMap<number, Wrote> = new Map(),
): Map<number, Wrote> {
	const all = new Map(before);
	for (const { profileId, messages } of chats) {
		if (profileId === null) continue;
		const { we, he } = all.get(profileId) ?? { we: false, he: false };
		const wrote = whoWroteIn(messages);
		all.set(profileId, { we: we || wrote.we, he: he || wrote.he });
	}
	return all;
}

const NONE: readonly OldAccount[] = [];

let read: { accounts: readonly OldAccount[]; wrote: Map<number, Wrote> } = {
	...{ accounts: [], wrote: new Map() },
};

/** With the chats brought from other accounts, he is the same person there. */
function everyone(): Map<number, Wrote> {
	// Read from the device once, and whoever asked hears when they are there.
	oldChats.load().catch((error: unknown) => console.error(error));
	const accounts = extra("oldChats") ? oldChats.accounts : NONE;
	// They hardly ever change, and there can be very many messages in them.
	if (read.accounts !== accounts)
		read = {
			accounts,
			wrote: whoWrote(accounts.flatMap(({ chats }) => chats)),
		};
	return whoWrote(chatCache()?.chats ?? [], read.wrote);
}

/** Everyone with a chat, whoever wrote and whether or not he answered. */
export const textedProfiles = (): Set<number> => new Set(everyone().keys());

/** Everyone we wrote to, and whether he ever wrote back. */
export const repliesByProfile = (): Map<number, boolean> =>
	new Map(
		[...everyone()]
			.filter(([, { we }]) => we)
			.map(([profileId, { he }]) => [profileId, he]),
	);

/** False while older chats are still missing, so an answer may be wrong. */
export const knowsEveryChat = (): boolean => chatCache()?.upToDate ?? false;
