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
import { keepReceivedAlbum } from "#lib/vault/keep-album.ts";
import { sharedWithoutLimit } from "#lib/vault/sources.ts";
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

	/** Only what was shared without a limit. */
	get canKeep() {
		const message = this.#message();
		return (
			this.canReply &&
			"expirationType" in message &&
			sharedWithoutLimit(message)
		);
	}

	/** The whole album, or one item of it. */
	readonly keep = (slide?: AlbumSlide) => {
		const { profile } = this.#conversation;
		if (profile === null) return;
		void keepReceivedAlbum(
			{
				albumId: this.#message().albumId,
				ownerProfileId: profile.profileId,
				person: profile.name,
			},
			slide === undefined ? undefined : String(slide.contentId),
		);
	};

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
