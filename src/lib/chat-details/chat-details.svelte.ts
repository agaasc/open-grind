import { SvelteMap } from "svelte/reactivity";

import { getTags } from "#lib/api/users/tags.ts";
import { chatCache } from "#lib/chat-cache/chat-cache.svelte.ts";
import { newestAt } from "#lib/chat-cache/chat-cache-state.svelte.ts";
import { type CachedChat, profileOf } from "#lib/chat-cache/model.ts";
import { giveToAll, noted, type Owner } from "#lib/details/details.svelte.ts";
import { extra } from "#lib/extras/extras.svelte.ts";
import { tagTextByKey } from "#lib/model/users/tags.ts";
import { oldChats } from "#lib/old-chats/old-chats.svelte.ts";
import { chatsOf, chatsWith } from "#lib/phones/phones.svelte.ts";
import { infoOf } from "#lib/saved-profiles/model.ts";
import { savedProfiles } from "#lib/saved-profiles/saved-profiles.svelte.ts";
import { Bits, whenNotTyping } from "#lib/util/unhurried.ts";
import {
	changesFrom,
	type OnProfile,
	type Suggestion,
	suggestionsFrom,
} from "./suggest";
import { type Telling, tellingOf } from "./tell";

/** What the tags are called, by key. Empty until the list is here. */
let tags = $state.raw<ReadonlyMap<string, string>>(new Map());
export const tagNames = (): ReadonlyMap<string, string> => tags;

export async function loadTags(): Promise<void> {
	if (tags.size > 0) return;
	try {
		tags = tagTextByKey(await getTags());
	} catch (error) {
		console.error(error);
	}
}

const tellings = new SvelteMap<number, Telling>();
/** What was read of each person, so that nothing is read twice. */
const readTo = new Map<number, string>();

const stateOf = (chats: readonly CachedChat[]): string =>
	chats
		.map(
			({ id, messages }) => `${id} ${messages.length} ${messages[0]?.id}`,
		)
		.join();

type Who = { profileId: number; ourProfileId: number };

/** Changes with every message, for an effect to follow. */
export const chatState = (who: Who): string =>
	extra("chatDetails") ? stateOf(chatsWith(who)) : "";

/** Reads the chats with one person, when there is something new in them. */
export async function readPerson(who: Who): Promise<void> {
	if (!extra("chatDetails")) return;
	const chats = chatsWith(who);
	const state = stateOf(chats);
	const { profileId } = who;
	if (readTo.get(profileId) === state) return;
	readTo.set(profileId, state);
	try {
		await Promise.all([loadTags(), whenNotTyping()]);
		const telling = await tellingOf(chats);
		if (readTo.get(profileId) === state) tellings.set(profileId, telling);
	} catch (error) {
		readTo.delete(profileId);
		throw error;
	}
}

export const suggestionsFor = (
	profileId: number,
	theirs: OnProfile | null,
	telling: Telling | undefined = tellings.get(profileId),
): Suggestion[] =>
	telling === undefined || !extra("chatDetails")
		? []
		: suggestionsFrom({
				told: telling.told,
				theirs,
				ours: noted(profileId),
				tags: new Set(tags.keys()),
				now: Date.now(),
			});

/** Tags that he wrote are not for him. His last word counts. */
export function dislikedBy(profileId: number): string[] {
	const said = new Map<string, boolean>();
	if (extra("chatDetails"))
		for (const { what, value } of tellings.get(profileId)?.told ?? [])
			if (what === "tag" || what === "not")
				said.set(value, what === "not");
	return [...said].flatMap(([tag, no]) => (no ? [tag] : []));
}

export const SAID_NO = "no";

/** The message in which he said no, until that was answered. */
export const saidNo = (profileId: number): string | null =>
	extra("chatDetails") && !noted(profileId).passed?.includes(SAID_NO)
		? (tellings.get(profileId)?.saidNo ?? null)
		: null;

/** His profile as it was last seen, without asking for it. */
export function lastSeenOf(
	profileId: number,
	chats: readonly CachedChat[] = (chatCache()?.chats ?? []).filter(
		(chat) => chat.profileId === profileId,
	),
): OnProfile | null {
	for (const chat of chats) {
		const profile = profileOf(chat);
		if (profile !== null) return profile as OnProfile;
	}
	const saved = savedProfiles.all.find(({ id }) => id === profileId);
	return saved === undefined ? null : (infoOf(saved) as OnProfile | null);
}

export type Addition = {
	owner: Owner;
	theirs: OnProfile | null;
	suggestions: readonly Suggestion[];
};

export const addSuggestions = (list: readonly Addition[]): Promise<void> =>
	giveToAll(
		list.map(({ owner, theirs, suggestions }) => ({
			owner,
			changes: changesFrom({
				...{ suggestions, theirs },
				given: noted(owner.profileId).given,
			}),
		})),
	);

export type ReadPerson = {
	owner: Owner;
	theirs: OnProfile | null;
	telling: Telling;
};

const SHOW_EVERY = 25;

/** Reads everyone's chats. It goes on when its page is left. */
class ReadingAll {
	people = $state.raw<readonly ReadPerson[]>([]);
	done = $state(0);
	total = $state(0);
	running = $state(false);
	#left: [number, CachedChat[]][] = [];
	#run = 0;

	/** With `anew` from the start, otherwise from where it was stopped. */
	async start(
		ourProfileId: number,
		{ anew = false }: { anew?: boolean } = {},
	): Promise<void> {
		if (this.running) return;
		this.running = true;
		const run = ++this.#run;
		try {
			await Promise.all([
				loadTags(),
				oldChats.load().catch(console.error),
				savedProfiles.load().catch(console.error),
			]);
			if (anew || this.#left.length === 0) this.#gather(ourProfileId);
			const saved = new Map(
				savedProfiles.all.map((one) => [one.id, one]),
			);
			const bits = new Bits();
			let found: ReadPerson[] = [];
			const show = () => {
				if (found.length > 0) this.people = [...this.people, ...found];
				found = [];
			};
			let read = 0;
			while (this.#left.length > 0 && run === this.#run) {
				const [profileId, chats] = this.#left[0]!;
				const telling = await tellingOf(chats, bits);
				if (run !== this.#run) break;
				if (telling.told.length > 0) {
					const info = saved.get(profileId);
					const [newest] = chats;
					const profile =
						chats.map(profileOf).find((one) => one !== null) ??
						(info === undefined ? null : infoOf(info));
					found.push({
						owner: {
							profileId,
							name: profile?.displayName ?? newest?.name ?? null,
							photo: newest?.photo ?? null,
						},
						theirs: profile as OnProfile | null,
						telling,
					});
				}
				this.#left.shift();
				this.done += chats.length;
				if (++read % SHOW_EVERY === 0) show();
				await bits.rest();
			}
			show();
		} finally {
			if (run === this.#run) this.running = false;
		}
	}

	stop(): void {
		this.#run++;
		this.running = false;
	}

	#gather(ourProfileId: number): void {
		const people = new Map<number, CachedChat[]>();
		for (const chat of chatsOf(ourProfileId)) {
			if (chat.profileId === null || chat.profileId === ourProfileId)
				continue;
			const known = people.get(chat.profileId);
			if (known) known.push(chat);
			else people.set(chat.profileId, [chat]);
		}
		for (const his of people.values())
			his.sort((a, b) => newestAt(b) - newestAt(a));
		this.#left = [...people].sort(
			([, [a]], [, [b]]) => newestAt(b!) - newestAt(a!),
		);
		this.people = [];
		this.done = 0;
		this.total = this.#left.reduce((sum, [, his]) => sum + his.length, 0);
	}
}

export const readingAll = new ReadingAll();
