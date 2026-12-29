import { extra } from "#lib/extras/extras.svelte.ts";
import { onProfileViewabilityChange } from "#lib/api/users/profile-viewability.ts";
import { onProfileLoad } from "#lib/api/users/profile-loads.ts";
import {
	preferencesLoaded,
	preferencesSnapshot,
} from "#lib/app-data/preferences.svelte.ts";
import { chatCache } from "#lib/chat-cache/chat-cache.svelte.ts";
import { oldChats } from "#lib/old-chats/old-chats.svelte.ts";
import { saveGridIn } from "#lib/grid/saved-grid.ts";
import { profileMediaUrl } from "#lib/util/media.ts";
import { setAccount } from "./account";
import { readCopiesWith } from "./copy";
import { SavedProfilesState, thumbId } from "./saved-profiles-state.svelte";
import { onMissing, onSeen } from "./seen";
import { nativeSavedProfiles, savedPhotoUrl } from "./store";
import { infoOf, type SavedProfile } from "./model";

const FORGET_AFTER_MS = 30_000;

export const saveProfiles = (): boolean =>
	extra("savedProfiles") &&
	preferencesLoaded() &&
	preferencesSnapshot().saveProfiles;

export const savedProfiles = new SavedProfilesState({
	store: nativeSavedProfiles,
	enabled: saveProfiles,
});

/** The small copy of his first photo, null when there is none here. */
export function savedFace({ photos, kept }: SavedProfile): string | null {
	const [hash] = photos;
	return hash !== undefined && kept.includes(thumbId(hash))
		? savedPhotoUrl(thumbId(hash))
		: null;
}

/** All of them, from Grindr's picture server while there is no copy yet. */
export const savedPhotos = ({ photos, kept }: SavedProfile): string[] =>
	photos.map((hash) =>
		kept.includes(hash)
			? savedPhotoUrl(hash)
			: profileMediaUrl({ mediaHash: hash, size: "full" }),
	);

/**
 * His photos for the page of his profile. Once there are copies only those
 * count, because Grindr may have deleted the others.
 */
export function savedMedias({ photos, kept }: SavedProfile): {
	mediaHash: string;
	takenOnGrindr: null;
	createdAt: null;
	src?: string;
}[] {
	const copies = photos.filter((hash) => kept.includes(hash));
	return (copies.length > 0 ? copies : photos).map((mediaHash) => ({
		...{ mediaHash, takenOnGrindr: null, createdAt: null },
		...(kept.includes(mediaHash) && { src: savedPhotoUrl(mediaHash) }),
	}));
}

/** Those someone chatted with stay, and they are known only a while later. */
export async function forgetOldProfiles(): Promise<void> {
	const cache = chatCache();
	// Then nobody knows with whom he chatted, and they would go as well.
	if (!extra("chatCache")) return;
	if (cache !== null && cache.phase === "opening") return;
	const chats = [
		...(cache?.chats ?? []),
		...oldChats.accounts.flatMap((account) => account.chats),
	];
	await savedProfiles.forgetOld({
		days: preferencesSnapshot().keepProfilesDays,
		chattedWith: new Set(chats.flatMap(({ profileId }) => profileId ?? [])),
	});
}

export function startSavedProfiles(ourProfileId: number): () => void {
	setAccount(ourProfileId);
	readCopiesWith((profileId) => {
		const saved = saveProfiles() ? savedProfiles.of(profileId) : null;
		return saved === null || saved.gone || saved.blockedAt !== null
			? null
			: infoOf(saved);
	});
	saveGridIn({
		ready: () => savedProfiles.load(),
		grid: (options) => savedProfiles.grid(options),
		note: (grid) => savedProfiles.noteGrid(grid),
		face: savedFace,
	});
	savedProfiles.load().catch((error: unknown) => console.error(error));
	const stops = [
		onSeen((seen) =>
			savedProfiles.see(seen.filter(({ id }) => id !== ourProfileId)),
		),
		onProfileLoad(({ profileId, profile }) => {
			if (profileId === ourProfileId) return;
			const { displayName: name, age, medias, isFavorite } = profile;
			savedProfiles.see([
				{
					...{ id: profileId, name, age, favorite: isFavorite },
					photos: medias.map(({ mediaHash }) => mediaHash),
					profile,
				},
			]);
		}),
		onMissing((missing) => savedProfiles.miss(missing)),
		onProfileViewabilityChange(({ profileId, viewable }) => {
			if (viewable) savedProfiles.unblocked(profileId);
		}),
	];
	const timer = setTimeout(() => {
		oldChats
			.load()
			.then(forgetOldProfiles)
			.catch((error: unknown) => console.error(error));
	}, FORGET_AFTER_MS);
	return () => {
		clearTimeout(timer);
		for (const stop of stops) stop();
		setAccount(null);
		saveGridIn(null);
		readCopiesWith(null);
		savedProfiles.flush().catch((error: unknown) => console.error(error));
	};
}
