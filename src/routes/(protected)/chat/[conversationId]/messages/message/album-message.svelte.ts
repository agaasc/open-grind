import { sharedWithUs } from "#lib/chat/shared-with-us.svelte.ts";
import { albumShares } from "#lib/chat/album-shares.svelte.ts";
import {
	albumReplyTarget,
	type AlbumSlide,
} from "#lib/components/album/album-lightbox.ts";
import {
	type AlbumContentReactionMessage,
	type AlbumContentReplyMessage,
	type AlbumMessage,
	draftFromAlbumContent,
	draftFromAlbumReaction,
} from "#lib/model/messaging/messages.ts";
import {
	type NoSaving,
	type Saving,
	savingOf,
	savingOwnAlbum,
	savingReceivedAlbum,
} from "#lib/vault/saving.ts";
import { albumDates, albumLimit } from "#lib/vault/sources.ts";
import { getConversationState } from "../../conversation-state.svelte";

type AlbumBody =
	| AlbumMessage["body"]
	| AlbumContentReplyMessage["body"]
	| AlbumContentReactionMessage["body"];

export class AlbumMessageState {
	#message: () => AlbumBody;
	#state = getConversationState();
	#conversation = $derived(this.#state());
	#peerProfileId = $derived(this.#conversation.profile?.profileId ?? null);

	constructor({ message }: { message: () => AlbumBody }) {
		this.#message = message;
	}

	get isOurAlbum() {
		return (
			this.#message().ownerProfileId === this.#conversation.ourProfileId
		);
	}

	get canReply() {
		return (
			this.#peerProfileId !== null &&
			this.#message().ownerProfileId === this.#peerProfileId
		);
	}

	/** We took away our own access. */
	get hasLeft() {
		return (
			!this.isOurAlbum && sharedWithUs.hasLeft(this.#message().albumId)
		);
	}

	get isViewable() {
		const message = this.#message();
		if (this.hasLeft) return false;
		if ("previewUrl" in message && message.previewUrl === null)
			return false;
		const viewable =
			"isViewable" in message ? message.isViewable : message.viewable;
		if (this.#peerProfileId === null) return viewable;
		return (
			albumShares.isSharedWith({
				albumId: message.albumId,
				profileId: this.#peerProfileId,
			}) ?? viewable
		);
	}

	/** When it was sent last. It may have more pictures since then. */
	get sharedAt(): number {
		const { albumId } = this.#message();
		return this.#conversation.messages.reduce(
			(latest, message) =>
				(message.type === "Album" ||
					message.type === "ExpiringAlbum" ||
					message.type === "ExpiringAlbumV2") &&
				message.body.albumId === albumId
					? Math.max(latest, message.timestamp)
					: latest,
			0,
		);
	}

	get saving(): Saving | NoSaving {
		const { albumId } = this.#message();
		if (this.isOurAlbum) return savingOwnAlbum(albumId);
		const { profile: peer, ourProfileId, messages } = this.#conversation;
		if (
			peer !== null &&
			peer.profileId === this.#message().ownerProfileId
		) {
			const { profileId, name } = peer;
			const limit = sharedWithUs.limitOf({ albumId, profileId });
			if (limit === "INDEFINITE")
				return savingReceivedAlbum({
					...{ albumId, ownerProfileId: profileId, person: name },
				});
			if (limit !== undefined) return limit;
		}
		// A reply does not tell the limit, the message that shared it does.
		let why: NoSaving = "UNKNOWN";
		for (const message of messages) {
			if (
				(message.type !== "Album" &&
					message.type !== "ExpiringAlbum" &&
					message.type !== "ExpiringAlbumV2") ||
				message.body.albumId !== albumId
			)
				continue;
			const saving = savingOf({ message, peer, ourProfileId });
			if (saving !== null) return saving;
			const limit = albumLimit(message);
			if (limit === "DATE")
				why = {
					shared: message.timestamp,
					until: Math.min(...albumDates(message)),
				};
			else if (limit !== "INDEFINITE") why = limit;
		}
		return why;
	}

	readonly reply = ({ slide, text }: { slide: AlbumSlide; text: string }) => {
		this.#conversation.send(
			[
				draftFromAlbumContent({
					target: albumReplyTarget({ album: this.#message(), slide }),
					text,
				}),
			],
			{ includeReply: false },
		);
	};

	readonly react = (slide: AlbumSlide) => {
		this.#conversation.send(
			[
				draftFromAlbumReaction({
					target: albumReplyTarget({ album: this.#message(), slide }),
				}),
			],
			{ includeReply: false },
		);
	};
}
