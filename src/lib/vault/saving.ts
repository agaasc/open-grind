import { extra } from "#lib/extras/extras.svelte.ts";
import { toast } from "svelte-sonner";

import { getAlbumContent } from "#lib/api/messaging/albums.ts";
import { getSingleMessage } from "#lib/api/messaging/messages.ts";
import { savableMedia } from "#lib/chat-cache/model.ts";
import { formatInteger } from "#lib/i18n/format.ts";
import { t } from "#lib/i18n/index.ts";
import { whileWorking } from "#lib/keep-alive/keep-alive.svelte.ts";
import type { ApiResponseMessage } from "#lib/model/messaging/messages.ts";
import { describeVaultError, reportKept } from "./describe";
import { vaultKnown } from "./known.svelte";
import type { VaultGroup, VaultSource } from "./model";
import {
	type AlbumLimit,
	albumSources,
	chatPhotosGroup,
	keepableAlbum,
	loadReceivedAlbum,
	myAlbumGroup,
	myAlbumGroupId,
	receivedAlbumGroupId,
	type ReceivedAlbum,
} from "./sources";
import { nativeVaultStore } from "./store";
import { vault } from "./vault.svelte";

const BETWEEN_MS = 400;

type Peer = { profileId: number; name: string | null } | null;

/** Something from a chat that can be saved, with fresh links when it is. */
export type Saving = {
	album: boolean;
	/** Where it is in the vault, once it is saved. */
	groupId: string;
	/** The one in that group, for what is not an album. */
	origin?: string;
	load: () => Promise<{ group: VaultGroup; sources: VaultSource[] }>;
};

/** Why an album can not be saved. */
export type NoSaving =
	| "limited"
	| Exclude<AlbumLimit, "INDEFINITE" | "DATE">
	| { shared: number; until: number };

export const canSave = (what: Saving | NoSaving): what is Saving =>
	typeof what === "object" && "load" in what;

export type SaveWay = "photos" | "vault";

export function savingOwnAlbum(albumId: number): Saving {
	return {
		album: true,
		groupId: myAlbumGroupId(albumId),
		load: async () => {
			const { albumName, content } = await getAlbumContent(albumId);
			return {
				group: myAlbumGroup({ albumId, albumName }),
				sources: albumSources(content),
			};
		},
	};
}

export const savingReceivedAlbum = (album: ReceivedAlbum): Saving => ({
	album: true,
	groupId: receivedAlbumGroupId(album.albumId),
	load: () => loadReceivedAlbum(album),
});

/**
 * What can be saved of a message. Nothing that was sent or shared to be seen
 * once, a few times, or for a limited time.
 */
export function savingOf({
	message,
	peer,
	ourProfileId,
}: {
	message: ApiResponseMessage;
	peer: Peer;
	ourProfileId: number;
}): Saving | null {
	if (message.unsent || !extra("vault")) return null;
	switch (message.type) {
		case "Album":
		case "ExpiringAlbum":
		case "ExpiringAlbumV2": {
			if (message.body.ownerProfileId === ourProfileId)
				return savingOwnAlbum(message.body.albumId);
			const album = keepableAlbum({ message, peer });
			return album === null ? null : savingReceivedAlbum(album);
		}
		case "Image":
		case "Video":
		case "PrivateVideo":
			break;
		default:
			return null;
	}
	if (savableMedia(message) === null) return null;
	const { conversationId, messageId, senderId } = message;
	// His profile may still be loading, or be gone. It is his all the same.
	const group = chatPhotosGroup(
		senderId === ourProfileId
			? null
			: (peer ?? { profileId: senderId, name: null }),
	);
	return {
		album: false,
		groupId: group.id,
		origin: messageId,
		load: async () => {
			// The link in the page may have run out by now.
			const fresh = await getSingleMessage({ conversationId, messageId });
			const savable = savableMedia(fresh.message);
			return {
				group,
				sources:
					savable === null
						? []
						: [
								{
									origin: messageId,
									url: savable.url,
									video: savable.media.type === "video",
								},
							],
			};
		},
	};
}

/** Whether it is in the vault already, or this one of an album. */
export const inVault = (saving: Saving, only = saving.origin): boolean =>
	vaultKnown.has(saving.groupId, only);

export const vaultLink = ({ groupId }: Pick<Saving, "groupId">): string =>
	`/settings/vault/${encodeURIComponent(groupId)}`;

export async function removeFromVault({
	groupId,
	origin,
}: Pick<Saving, "groupId" | "origin">): Promise<void> {
	try {
		await vault.unlock();
		const ids = vault.items
			.filter(
				(item) =>
					item.group.id === groupId &&
					(origin === undefined || item.origin === origin),
			)
			.map(({ id }) => id);
		await vault.remove(ids);
		toast.success(t("added.vault.save.removed"));
	} catch (error) {
		console.error(error);
		toast.error(describeVaultError(error));
	}
}

let busy = false;

async function toPhotos(sources: readonly VaultSource[]): Promise<void> {
	const id = "save-to-photos";
	const total = sources.length;
	let failed = 0;
	try {
		for (const [done, { url, video }] of sources.entries()) {
			toast.loading(
				t("added.vault.save.running", {
					done: formatInteger(done + 1),
					total: formatInteger(total),
				}),
				{ id },
			);
			if (done > 0)
				await new Promise((next) => setTimeout(next, BETWEEN_MS));
			try {
				await nativeVaultStore.savePhoto({ url, video });
			} catch (error) {
				// Without the permission none of the others can work.
				if (
					describeVaultError(error) ===
					t("added.vault.errors.noPhotos")
				)
					throw error;
				console.error(error);
				failed += 1;
			}
		}
	} catch (error) {
		toast.dismiss(id);
		throw error;
	}
	if (failed > 0)
		toast.error(t("added.vault.someFailed", { count: failed }), { id });
	else
		toast.success(t("added.vault.photosSavedCount", { count: total }), {
			id,
		});
}

/** Albums for which he did not want to open the vault, until a restart. */
const declined = new Set<string>();

/**
 * An album from the vault was opened. What is new in it goes there too, by
 * itself. Face ID is asked only when the vault is locked and there is something.
 */
export async function updateInVault({
	saving,
	origins,
}: {
	saving: Saving;
	/** Those in the album now. */
	origins: readonly string[];
}): Promise<void> {
	const { groupId } = saving;
	const isNew = (origin: string) => !vaultKnown.has(groupId, origin);
	if (busy || declined.has(groupId) || !origins.some(isNew)) return;
	busy = true;
	try {
		try {
			await vault.unlock();
		} catch (error) {
			declined.add(groupId);
			throw error;
		}
		if (!origins.some(isNew)) return;
		await whileWorking("added.vault.title", async () => {
			const { group, sources } = await saving.load();
			// Also those he deleted from the vault, all of the album is kept.
			const { saved, failed } = await vault.keep(group, sources);
			if (saved > 0)
				toast.success(t("added.vault.save.updated", { count: saved }));
			if (failed > 0)
				toast.error(t("added.vault.someFailed", { count: failed }));
		});
	} catch (error) {
		// He only wanted to look at it.
		console.error(
			"Could not bring an album in the vault up to date",
			error,
		);
	} finally {
		busy = false;
	}
}

/** Saves all of it, or only one item, and says what came of it. */
export async function save({
	saving,
	way,
	only,
}: {
	saving: Saving;
	way: SaveWay;
	only?: string;
}): Promise<void> {
	if (busy) return;
	busy = true;
	try {
		// Face ID first, so that nothing is loaded for a no.
		if (way === "vault") await vault.unlock();
		await whileWorking("added.vault.title", async () => {
			const { group, sources } = await saving.load();
			const wanted =
				only === undefined
					? sources
					: sources.filter(({ origin }) => origin === only);
			if (wanted.length === 0) toast.info(t("added.vault.save.nothing"));
			else if (way === "photos") await toPhotos(wanted);
			else reportKept(await vault.keep(group, wanted));
		});
	} catch (error) {
		console.error(error);
		toast.error(describeVaultError(error));
	} finally {
		busy = false;
	}
}
