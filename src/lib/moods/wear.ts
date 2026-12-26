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
import { uploadCopy } from "./copies";
import {
	isWorn,
	type Looks,
	looksOf,
	photosToWear,
	profileUpdateFor,
	restOf,
} from "./model";

const APPROVED = 1;

export type WearResult = {
	/** How the profile looked before, to go back to. */
	before: Looks;
	texts: { ok: true } | { ok: false; rejected: ModeratedField[] | null };
	photos: { ok: boolean; gone: number; inReview: number; refused: number };
	/** The new names of photos that came along from another account. */
	uploaded: Record<string, string>;
};

export const wornWithoutTrouble = ({ texts, photos }: WearResult): boolean =>
	texts.ok &&
	photos.ok &&
	[photos.gone, photos.inReview, photos.refused].every((n) => n === 0);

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
	const before: Looks = {
		...looksOf(profile),
		...(looks.rest && { rest: restOf(profile) }),
	};
	const result: WearResult = {
		before,
		texts: { ok: true },
		photos: { ok: true, gone: 0, inReview: 0, refused: 0 },
		uploaded: {},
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
		const wanted: string[] = [];
		for (const hash of looks.photos) {
			const copy = looks.copies?.[hash];
			if (states.has(hash) || copy === undefined) {
				wanted.push(hash);
				continue;
			}
			try {
				const { mediaHash, pending } = await uploadCopy(copy);
				result.uploaded[hash] = mediaHash;
				states.set(
					mediaHash,
					pending ? PROFILE_PHOTO_AWAITING_REVIEW : APPROVED,
				);
				wanted.push(mediaHash);
			} catch (error) {
				console.error(error);
				result.photos.refused += 1;
			}
		}
		const { photos, gone } = photosToWear({
			wanted,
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
