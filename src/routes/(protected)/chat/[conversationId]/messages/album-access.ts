import { albumShares } from "#lib/chat/album-shares.svelte.ts";
import type { ApiResponseMessage } from "#lib/model/messaging/messages.ts";

type AlbumAccess = { albumId: number; shared: boolean };

/** Whether the other person can open the album that this message of ours shared. */
export function albumAccessOf({
	message,
	ourProfileId,
	peerProfileId,
}: {
	message: ApiResponseMessage;
	ourProfileId: number;
	peerProfileId: number | null;
}): AlbumAccess | null {
	switch (message.type) {
		case "Album":
		case "ExpiringAlbum":
		case "ExpiringAlbumV2":
			break;
		default:
			return null;
	}
	const { albumId, ownerProfileId, isViewable } = message.body;
	if (
		message.unsent ||
		peerProfileId === null ||
		message.senderId !== ourProfileId ||
		ownerProfileId !== ourProfileId
	)
		return null;
	return {
		albumId,
		shared:
			albumShares.isSharedWith({ albumId, profileId: peerProfileId }) ??
			isViewable,
	};
}
