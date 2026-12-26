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
import { type Saving, savingOf, savingOwnAlbum } from "#lib/vault/saving.ts";
import { keepableAlbum } from "#lib/vault/sources.ts";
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

	get isViewable() {
		const message = this.#message();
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

	/** Null when it was shared for a limited time, as far as known. */
	get saving(): Saving | null {
		const { albumId } = this.#message();
		if (this.isOurAlbum) return savingOwnAlbum(albumId);
		const { profile: peer, ourProfileId, messages } = this.#conversation;
		// A reply does not tell the limit, the message that shared it does.
		for (const message of messages) {
			if (keepableAlbum({ message, peer })?.albumId === albumId)
				return savingOf({ message, peer, ourProfileId });
		}
		return null;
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
