import { leaveAlbum, unshareAlbum } from "#lib/api/messaging/albums.ts";
import { sharedWithUs } from "#lib/chat/shared-with-us.svelte.ts";

/**
 * Takes us off the list of those who can open his album. How Grindr wants that
 * from the receiver is not known for sure, so its own list decides whether it
 * worked. Answers whether we have no access now.
 */
export async function giveBackAlbum({
	albumId,
	ownerProfileId,
	ourProfileId,
}: {
	albumId: number;
	ownerProfileId: number;
	ourProfileId: number;
}): Promise<boolean> {
	const gone = async () => {
		await sharedWithUs.load(ownerProfileId);
		return !sharedWithUs
			.by(ownerProfileId)
			.some((album) => album.albumId === albumId);
	};
	if (await gone()) return true;
	for (const ask of [
		// Names only us, so it can not touch anyone else.
		() => unshareAlbum({ albumId, profileIds: [ourProfileId] }),
		() => leaveAlbum(albumId),
	]) {
		try {
			await ask();
		} catch (error) {
			console.error(error);
		}
		if (await gone()) return true;
	}
	return false;
}
