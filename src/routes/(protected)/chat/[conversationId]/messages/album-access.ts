import { albumShares } from "#lib/chat/album-shares.svelte.ts";
import type { AlbumExpirationType } from "#lib/model/messaging/albums.ts";
import type { ApiResponseMessage } from "#lib/model/messaging/messages.ts";

type AlbumAccess = {
	albumId: number;
	shared: boolean;
	/** How it was shared, so that sharing it again never gives more. */
	limit: AlbumExpirationType;
};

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
	const { albumId, ownerProfileId, isViewable, expirationType } =
		message.body;
	if (
		message.unsent ||
		peerProfileId === null ||
		message.senderId !== ourProfileId ||
		ownerProfileId !== ourProfileId
	)
		return null;
	return {
		albumId,
		limit:
			expirationType ??
			(message.type === "Album" ? "INDEFINITE" : "ONCE"),
		shared:
			albumShares.isSharedWith({ albumId, profileId: peerProfileId }) ??
			isViewable,
	};
}

/** The album that someone else shared with this message. */
export function receivedAlbumOf({
	message,
	ourProfileId,
}: {
	message: ApiResponseMessage;
	ourProfileId: number;
}): { albumId: number; ownerProfileId: number } | null {
	switch (message.type) {
		case "Album":
		case "ExpiringAlbum":
		case "ExpiringAlbumV2":
			break;
		default:
			return null;
	}
	const { albumId, ownerProfileId } = message.body;
	return message.unsent ||
		message.senderId === ourProfileId ||
		!ownerProfileId ||
		ownerProfileId === ourProfileId
		? null
		: { albumId, ownerProfileId };
}
