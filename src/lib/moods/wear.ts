import {
	type ModeratedField,
	ProfileModerationError,
} from "#lib/api/users/profile-moderation.ts";
import {
	getProfile,
	getProfileUploadedPhotos,
	invalidateProfile,
	saveProfilePhotos,
	updateOwnProfile,
} from "#lib/api/users/profiles.ts";
import { PROFILE_PHOTO_AWAITING_REVIEW } from "#lib/model/users/profiles.ts";
import { deepEqual } from "#lib/util/deep-equal.ts";
import {
	isWorn,
	type Looks,
	looksOf,
	photosToWear,
	profileUpdateFor,
} from "./model";

export type WearResult = {
	/** How the profile looked before, to go back to. */
	before: Looks;
	texts: { ok: true } | { ok: false; rejected: ModeratedField[] | null };
	photos: { ok: boolean; gone: number; inReview: number };
};

export const wornWithoutTrouble = ({ texts, photos }: WearResult): boolean =>
	texts.ok && photos.ok && photos.gone === 0 && photos.inReview === 0;

/** Changes the profile on Grindr to a mood, and says what did not work. */
export async function wear({
	profileId,
	looks,
}: {
	profileId: number;
	looks: Looks;
}): Promise<WearResult> {
	// Another device may have changed what a mood leaves alone.
	if (!__DEMO__) invalidateProfile(profileId);
	const profile = await getProfile(profileId);
	const before = looksOf(profile);
	const result: WearResult = {
		before,
		texts: { ok: true },
		photos: { ok: true, gone: 0, inReview: 0 },
	};
	if (isWorn({ looks, profile })) return result;

	const textsWorn = isWorn({
		looks: { ...looks, photos: before.photos },
		profile,
	});
	if (!textsWorn) {
		try {
			await updateOwnProfile({
				cacheProfileId: profileId,
				profile: profileUpdateFor({ profile, looks }),
			});
		} catch (error) {
			console.error(error);
			result.texts = {
				ok: false,
				rejected:
					error instanceof ProfileModerationError
						? error.rejected
						: null,
			};
		}
	}

	if (looks.photos.length === 0 || deepEqual(looks.photos, before.photos))
		return result;
	try {
		const { medias } = await getProfileUploadedPhotos({ selected: false });
		const states = new Map(
			[...profile.medias, ...medias].map(({ mediaHash, state }) => [
				mediaHash,
				state,
			]),
		);
		const { photos, gone } = photosToWear({
			wanted: looks.photos,
			onGrindr: new Set(states.keys()),
		});
		result.photos.gone = gone;
		result.photos.inReview = photos.filter(
			(hash) => states.get(hash) === PROFILE_PHOTO_AWAITING_REVIEW,
		).length;
		// Never leave the profile without a photo.
		if (photos.length > 0)
			await saveProfilePhotos({
				cacheProfileId: profileId,
				mediaHashes: photos,
			});
		else result.photos.ok = false;
	} catch (error) {
		console.error(error);
		result.photos.ok = false;
	}
	return result;
}
