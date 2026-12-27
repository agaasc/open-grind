import { leaveAlbum, unshareAlbum } from "#lib/api/messaging/albums.ts";
import { sharedWithUs } from "#lib/chat/shared-with-us.svelte.ts";

type OurAccess = { albumId: number; ourProfileId: number };

/** Asks Grindr to take us off his album. Fails with the answer of Grindr. */
export async function askToLeave({
	albumId,
	ourProfileId,
}: OurAccess): Promise<void> {
	try {
		await leaveAlbum(albumId);
	} catch (refusal) {
		console.error(refusal);
		// Names only us, so it can not touch anyone else.
		await unshareAlbum({ albumId, profileIds: [ourProfileId] }).catch(
			() => {
				throw refusal;
			},
		);
	}
	sharedWithUs.leave(albumId);
}

const CHECKS = 3;

/**
 * Takes away our access and looks at the list of Grindr whether it is gone,
 * which can take a moment. The messages in the chat are left alone.
 */
export async function removeOurAccess({
	albumId,
	ownerProfileId,
	ourProfileId,
	wait = () => new Promise((resolve) => setTimeout(resolve, 1500)),
}: OurAccess & {
	ownerProfileId: number;
	wait?: () => Promise<void>;
}): Promise<boolean> {
	await askToLeave({ albumId, ourProfileId });
	for (let check = 0; check < CHECKS; check++) {
		if (check > 0) await wait();
		try {
			await sharedWithUs.load(ownerProfileId);
		} catch (error) {
			// Grindr accepted it, only the look at the list failed.
			console.warn(error);
			return true;
		}
		const stillOpens = sharedWithUs
			.by(ownerProfileId)
			.some((album) => album.albumId === albumId);
		if (!stillOpens) {
			sharedWithUs.leave(albumId);
			return true;
		}
	}
	return false;
}
