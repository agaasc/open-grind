import {
	getAlbumContent,
	getAlbumsSharedBy,
} from "#lib/api/messaging/albums.ts";
import { hasNoPlaysLeft, isVideoContent } from "#lib/components/album/album.ts";
import { demoMediaUrl } from "#lib/demo/index.ts";
import { t } from "#lib/i18n/index.ts";
import type {
	AlbumContent,
	AlbumExpirationType,
} from "#lib/model/messaging/albums.ts";
import type { ApiResponseMessage } from "#lib/model/messaging/messages.ts";
import {
	AlbumLimitedError,
	type VaultGroup,
	type VaultItem,
	type VaultSource,
} from "./model";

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

/** Who sent a message, when the chats on this device say it was not us. */
export type SenderOf = (
	messageId: string,
) => { profileId: number; name: string | null } | null;

/**
 * An older version filed what someone sent under our own photos when his profile
 * was not there yet. Answers what belongs to him, and what he has already.
 */
export function misfiled(
	items: readonly VaultItem[],
	senderOf: SenderOf,
): { moved: VaultItem[]; doubles: string[] } {
	const ours = chatPhotosGroup(null).id;
	const filed = new Set(items.map(({ group, origin }) => group.id + origin));
	const moved: VaultItem[] = [];
	const doubles: string[] = [];
	for (const item of items) {
		const from = item.group.id === ours ? senderOf(item.origin) : null;
		if (from === null) continue;
		const group = chatPhotosGroup(from);
		if (filed.has(group.id + item.origin)) doubles.push(item.id);
		else moved.push({ ...item, group, updatedAt: Date.now() });
	}
	return { moved, doubles };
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

export function receivedAlbumGroup({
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
	// What he chose, when Grindr says it. The message may tell less.
	const listed = await getAlbumsSharedBy(album.ownerProfileId).catch(
		(error: unknown) => {
			console.warn(error);
			return [];
		},
	);
	const limit = listed.find(
		({ albumId }) => albumId === album.albumId,
	)?.expirationType;
	if (limit && limit !== "INDEFINITE") throw new AlbumLimitedError(limit);
	const { albumName, content } = await getAlbumContent(album.albumId);
	return {
		group: receivedAlbumGroup({ album, title: albumName }),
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
export function albumLimit(
	message: Pick<AlbumShareMessage, "type" | "body" | "timestamp">,
	now = Date.now(),
): AlbumLimit {
	const { type, body, timestamp } = message;
	if (body.expirationType) return body.expirationType;
	const dates = albumDates(message);
	if (type !== "Album") return dates.length > 0 ? "DATE" : "UNKNOWN";
	const isNoLimit = (date: number) =>
		date > timestamp + LONGEST_LIMIT_MS + SLACK_MS ||
		date < now - SLACK_MS ||
		(date <= now + GRINDRS_OWN_MS && !isAChoice(date - timestamp));
	return dates.every(isNoLimit) ? "INDEFINITE" : "DATE";
}

/**
 * The longest limit there is to choose, counted from when he shared it. A later
 * date is something else, and so is one that has passed while Grindr still
 * opens the album. Saving asks Grindr for it anew, so nothing that has really
 * ended can be saved.
 */
const LONGEST_LIMIT_MS = 24 * 60 * 60 * 1000;
const SLACK_MS = 60 * 60 * 1000;

/**
 * With an album that has no limit Grindr sends a date about 10 minutes from
 * now, which moves on every time the chat is loaded. What he chose stays put,
 * at 10 minutes, an hour or a day after he shared it.
 */
const GRINDRS_OWN_MS = 15 * 60 * 1000;
const CHOICES_MS = [10, 60, 24 * 60].map((minutes) => minutes * 60 * 1000);
const NEAR_MS = 3 * 60 * 1000;
const isAChoice = (after: number): boolean =>
	CHOICES_MS.some((choice) => Math.abs(after - choice) <= NEAR_MS);

export const albumDates = ({
	body: { expiresAt, viewableUntil = null },
}: Pick<AlbumShareMessage, "body">): number[] =>
	[expiresAt, viewableUntil].filter((date) => date !== null);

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
