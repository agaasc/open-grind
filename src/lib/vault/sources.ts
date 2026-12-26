import { getAlbumContent } from "#lib/api/messaging/albums.ts";
import { hasNoPlaysLeft, isVideoContent } from "#lib/components/album/album.ts";
import { demoMediaUrl } from "#lib/demo/index.ts";
import { t } from "#lib/i18n/index.ts";
import type {
	AlbumContent,
	AlbumExpirationType,
} from "#lib/model/messaging/albums.ts";
import type { ApiResponseMessage } from "#lib/model/messaging/messages.ts";
import type { VaultGroup, VaultSource } from "./model";

export const myAlbumGroupId = (albumId: number): string => `mine-${albumId}`;

export function myAlbumGroup(album: {
	albumId: number;
	albumName: string | null;
}): VaultGroup {
	return {
		id: myAlbumGroupId(album.albumId),
		source: "mine",
		title: album.albumName || null,
		profilePhotos: false,
		person: null,
		profileId: null,
	};
}

export function profilePhotosGroup(ourProfileId: number): VaultGroup {
	return {
		id: `profile-${ourProfileId}`,
		source: "mine",
		title: null,
		profilePhotos: true,
		person: null,
		profileId: null,
	};
}

/** Single photos and videos of one chat. Null for those we sent. */
export function chatPhotosGroup(
	from: { profileId: number; name: string | null } | null,
): VaultGroup {
	return {
		id: from === null ? "chat-mine" : `chat-${from.profileId}`,
		source: from === null ? "mine" : "received",
		title: from === null ? t("added.vault.chatPhotos") : null,
		profilePhotos: false,
		person: from?.name || null,
		profileId: from?.profileId ?? null,
	};
}

type AlbumShareMessage = Extract<
	ApiResponseMessage,
	{ type: "Album" | "ExpiringAlbum" | "ExpiringAlbumV2" }
>;

export type ReceivedAlbum = {
	albumId: number;
	ownerProfileId: number;
	person: string | null;
};

export const receivedAlbumGroupId = (albumId: number): string =>
	`received-${albumId}`;

function receivedGroup({
	album: { albumId, ownerProfileId, person },
	title,
}: {
	album: ReceivedAlbum;
	title: string | null;
}): VaultGroup {
	return {
		id: receivedAlbumGroupId(albumId),
		source: "received",
		title: title || null,
		profilePhotos: false,
		person: person || null,
		profileId: ownerProfileId,
	};
}

export function albumSources(content: readonly AlbumContent[]): VaultSource[] {
	return content
		.filter((item) => !item.processing && !hasNoPlaysLeft(item))
		.map((item) => ({
			origin: String(item.contentId),
			url: item.url,
			video: isVideoContent(item.contentType),
		}));
}

export function profilePhotoSource(mediaHash: string): VaultSource {
	return {
		origin: mediaHash,
		url: __DEMO__
			? demoMediaUrl(mediaHash)
			: `https://cdns.grindr.com/images/profile/1024x1024/${mediaHash}`,
		video: false,
	};
}

/** What can be kept of an album that someone shared, with fresh links. */
export async function loadReceivedAlbum(
	album: ReceivedAlbum,
): Promise<{ group: VaultGroup; sources: VaultSource[] }> {
	const { albumName, content } = await getAlbumContent(album.albumId);
	return {
		group: receivedGroup({ album, title: albumName }),
		sources: albumSources(content),
	};
}

/** An end date alone, or nothing at all, does not name the limit. */
export type AlbumLimit = AlbumExpirationType | "DATE" | "UNKNOWN";

/**
 * Whoever shares an album once or for a limited time set that limit on
 * purpose, so those are never kept. What he chose counts before the dates:
 * Grindr can send dates with an album that he shared without a limit.
 */
export function albumLimit({
	type,
	body: { expiresAt, viewableUntil = null, expirationType = null },
}: Pick<AlbumShareMessage, "type" | "body">): AlbumLimit {
	if (expirationType !== null) return expirationType;
	if (expiresAt !== null || viewableUntil !== null) return "DATE";
	return type === "Album" ? "INDEFINITE" : "UNKNOWN";
}

/** The album in a message, if it may be kept. */
export function keepableAlbum({
	message,
	peer,
}: {
	message: ApiResponseMessage;
	peer: { profileId: number; name: string | null } | null;
}): ReceivedAlbum | null {
	switch (message.type) {
		case "Album":
		case "ExpiringAlbum":
		case "ExpiringAlbumV2":
			break;
		default:
			return null;
	}
	const { body } = message;
	if (
		peer === null ||
		message.unsent ||
		message.senderId !== peer.profileId ||
		body.ownerProfileId !== peer.profileId ||
		!body.isViewable
	)
		return null;
	return albumLimit(message) === "INDEFINITE"
		? {
				albumId: body.albumId,
				ownerProfileId: peer.profileId,
				person: peer.name,
			}
		: null;
}
