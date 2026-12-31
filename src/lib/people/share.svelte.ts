import { signedInProfileIdSnapshot } from "#lib/api/current-session.ts";
import { nativeArchive } from "#lib/archive/native.ts";
import { chatCache } from "#lib/chat-cache/chat-cache.svelte.ts";
import { extra } from "#lib/extras/extras.svelte.ts";
import { gridState } from "#lib/grid/grid-state.svelte.ts";
import { isMyMeets } from "#lib/mymeets/here.ts";
import { neighbours } from "#lib/mymeets/neighbours.ts";
import { usesMyMeets } from "#lib/mymeets/together.svelte.ts";
import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
import { talks } from "#lib/private-history/talking.svelte.ts";
import type { SavedProfile } from "#lib/saved-profiles/model.ts";
import { savedProfiles } from "#lib/saved-profiles/saved-profiles.svelte.ts";
import { vault } from "#lib/vault/vault.svelte.ts";
import {
	mergePeople,
	type People,
	peopleToShare,
	photosToShare,
	readPart,
	withPhotos,
	writeParts,
} from "./model";

const EVERY_MS = 5 * 60_000;

/** As it lies in the folder, part by part. */
const parts = new Map<number, string>();
let sharedAt = 0;
/** Those in the journal are known only while it is open. */
let pinnedLast = "";

export function forgetPeople(): void {
	parts.clear();
	sharedAt = 0;
	pinnedLast = "";
}

/** Someone new has to be there without the usual wait. */
export const shareAgain = (): void => {
	sharedAt = 0;
};

async function readNew(): Promise<SavedProfile[]> {
	const read = await nativeArchive.readPeople(parts.size > 0);
	for (const [part, text] of read) parts.set(part, text);
	return read.flatMap(([, text]) => readPart(text));
}

/** With MyMeets on one of his devices, whichever that is. */
const isWanted = async (): Promise<boolean> =>
	usesMyMeets() || (await neighbours.isHere("mymeets"));

/** Open Grind tells whom it knows, and MyMeets takes that over. */
export async function exchangePeople(): Promise<void> {
	if (isMyMeets) {
		await savedProfiles.load();
		savedProfiles.adopt(await readNew());
		return;
	}
	if (!extra("myMeets") || !extra("savedProfiles") || !savedProfiles.loaded)
		return;
	const pinned = new Set(
		[
			...privateHistory.people.map(({ profileId }) => profileId),
			...vault.items.map(({ group }) => group.profileId),
		].filter((id) => id !== null),
	);
	const pins = [...pinned].sort((a, b) => a - b).join();
	const now = Date.now();
	if (now - sharedAt < EVERY_MS && pins === pinnedLast) return;
	if (!(await isWanted())) return;
	await readNew();
	const theirs: People = new Map(
		[...parts.values()]
			.flatMap(readPart)
			.map((profile) => [profile.id, profile]),
	);
	const cache = chatCache();
	const chats = cache?.chats ?? [];
	const account = cache?.ourProfileId ?? signedInProfileIdSnapshot();
	const merged = mergePeople({
		theirs,
		ours: peopleToShare({
			...{ profiles: savedProfiles.all, chats, talks: talks() },
			metres: (id) => {
				const tile = gridState.profileById(id);
				return tile?.type === "rendered"
					? (tile.distance ?? null)
					: null;
			},
			...{ pinned, account, now },
		}),
		now,
	});
	const there = await nativeArchive.sharePhotos(
		photosToShare({ people: merged, chats, pinned, account }),
	);
	const changed = writeParts(withPhotos(merged, new Set(there)))
		.map((text, part): [number, string] => [part, text])
		.filter(([part, text]) => (parts.get(part) ?? "[]") !== text);
	if (changed.length > 0) await nativeArchive.writePeople(changed);
	for (const [part, text] of changed) parts.set(part, text);
	sharedAt = now;
	pinnedLast = pins;
}
