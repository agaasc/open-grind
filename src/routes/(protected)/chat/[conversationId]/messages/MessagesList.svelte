<script lang="ts">
	import { goto } from "$app/navigation";
	import { extra } from "#lib/extras/extras.svelte.ts";
	import { onMount, tick } from "svelte";
	import { toast } from "svelte-sonner";

	import { ProfileOutOfReachError } from "#lib/api/api-error.ts";
	import { promptCopyError } from "#lib/api/error-copy.ts";
	import { showErrorToast } from "#lib/api/error-toast.ts";
	import { tieredFeature } from "#lib/api/error-urn.ts";
	import {
		deleteMessageForMe,
		unsendMessage,
	} from "#lib/api/messaging/messages.ts";
	import ReportSheet from "#lib/components/report/ReportSheet.svelte";
	import {
		offerEntitlementBypass,
		reportRefusedDespiteBypass,
	} from "#lib/entitlements/bypass.svelte.ts";
	import {
		detailsFromChat,
		detailsHref,
	} from "#lib/details/open-details.svelte.ts";
	import { nameFor } from "#lib/details/details.svelte.ts";
	import { t } from "#lib/i18n/index.ts";
	import { focusIsLost } from "#lib/platform/reveal-keyboard-focus.ts";
	import { RovingFocusState } from "#lib/util/roving-focus-state.svelte.ts";
	import {
		type ConversationState,
		getConversationState,
		type OptimisticMessage,
	} from "../conversation-state.svelte";
	import { AlbumShareActions } from "../message-composer/attachments/albums/album-share-actions.svelte";
	import { processMessages } from "../messages";
	import { sharedWithUs } from "#lib/chat/shared-with-us.svelte.ts";
	import { vaultKnown } from "#lib/vault/known.svelte.ts";
	import { thisChat } from "#lib/vault/this-chat.svelte.ts";
	import { savingOf } from "#lib/vault/saving.ts";
	import type { AlbumExpirationType } from "#lib/model/messaging/albums.ts";
	import { removeOurAccess } from "#lib/albums/leave-album.ts";
	import { albumAccessOf, receivedAlbumOf } from "./album-access";
	import { setMediaRenewal } from "./message/media-renewal";
	import Message from "./message/Message.svelte";

	let {
		seenMessageIds,
		foundMessageId = null,
	}: { seenMessageIds: Set<string>; foundMessageId?: string | null } =
		$props();

	const MESSAGE_CELL =
		'a[href], button, [role="slider"]:not([aria-disabled="true"])';

	let reportOpen = $state(false);
	let reportProfileId = $state<number | null>(null);

	const conversationState = $derived(getConversationState()());
	setMediaRenewal(() => conversationState.dynamicRefresh.renewMedia());

	const chronological = $derived(conversationState.messages.toReversed());
	const messageIds = $derived(
		chronological.map((message) => message.messageId),
	);

	function messageCells(article: HTMLElement): HTMLElement[] {
		return [...article.querySelectorAll<HTMLElement>(MESSAGE_CELL)].filter(
			(cell) => cell.getClientRects().length > 0,
		);
	}

	const roving = new RovingFocusState({
		keys: () => messageIds,
		orientation: "vertical",
		cells: messageCells,
		primaryCell: (cells) =>
			cells.find((cell) => cell.dataset.slot === "message-actions") ??
			cells[0]!,
		cellOnRowChange: "primary",
		followScroll: "last-visible",
		consumeAtEdge: ["left", "right"],
	});

	onMount(() => void vaultKnown.load());

	$effect(() => {
		roving.activeKey ??= messageIds.at(-1) ?? null;
	});

	async function focusMessageAt(index: number) {
		await tick();
		if (!focusIsLost() || messageIds.length === 0) return;
		void roving.focus({
			key: messageIds[Math.min(index, messageIds.length - 1)],
		});
	}

	const layoutByMessageId = $derived(
		new Map(
			processMessages({
				messages: conversationState.messages,
				ourProfileId: conversationState.ourProfileId,
			}).map((layout) => [layout.messageId, layout] as const),
		),
	);

	async function unsend({
		state,
		messageId,
	}: {
		state: ConversationState;
		messageId: string;
	}) {
		const { revert } = state.markMessageAsUnsent(messageId);
		try {
			await unsendMessage({
				conversationId: state.conversationId,
				messageId,
			});
		} catch (error) {
			revert();
			throw error;
		}
	}

	async function requestUnsend(messageId: string) {
		const state = conversationState;
		try {
			await unsend({ state, messageId });
		} catch (error) {
			console.error(error);
			if (tieredFeature(error) === "UnsentMessage") {
				const lease = await offerEntitlementBypass({
					reason: "chat.conversation.bypassReason.unsend",
				});
				if (lease === null) return;
				await unsend({ state, messageId })
					.catch(reportRefusedDespiteBypass)
					.finally(lease.release);
				return;
			}
			showErrorToast({
				label: t("chat.messages.errors.unsendFailed"),
				error,
			});
		}
	}

	const albumShareActions = new AlbumShareActions();

	async function setAlbumShared({
		albumId,
		shared,
		limit,
	}: {
		albumId: number;
		shared: boolean;
		limit?: AlbumExpirationType;
	}) {
		const { profile } = conversationState;
		if (!profile) return;
		const { profileId, name } = profile;
		try {
			await albumShareActions.update({
				...{ albumId, profileId, shared, limit },
			});
		} catch (error) {
			console.error(error);
			showErrorToast({
				label: shared
					? t("common.albumShare.errors.shareFailed")
					: t("added.albumAccess.stopFailed"),
				error,
			});
			return;
		}
		if (shared) return;
		toast.success(
			name
				? t("added.albumAccess.stopped", { name })
				: t("added.albumAccess.stoppedUnnamed"),
		);
	}

	/** Takes away our access. The message stays where it is. */
	async function leave(album: { albumId: number; ownerProfileId: number }) {
		const { ourProfileId } = conversationState;
		const id = "leave-album";
		toast.loading(t("added.albumAccess.leaving"), { id });
		try {
			const gone = await removeOurAccess({ ...album, ourProfileId });
			toast.dismiss(id);
			if (gone) toast.success(t("added.albumAccess.left"));
			else toast.warning(t("added.albumAccess.notLeft"));
		} catch (error) {
			console.error(error);
			toast.dismiss(id);
			showErrorToast({ label: t("added.albumAccess.refused"), error });
		}
	}

	async function deleteForMe({
		message,
		fromKeyboard,
	}: {
		message: OptimisticMessage;
		fromKeyboard: boolean;
	}) {
		const state = conversationState;
		const index = messageIds.indexOf(message.messageId);
		const { revert } = state.remove(message.messageId);
		if (fromKeyboard) void focusMessageAt(index);
		if (message.status === "error") return;
		try {
			await deleteMessageForMe({
				conversationId: state.conversationId,
				messageId: message.messageId,
			});
		} catch (error) {
			console.error(error);
			showErrorToast({
				label: t("chat.messages.errors.deleteFailed"),
				error,
			});
			revert();
		}
	}
</script>

<div class="flex flex-col gap-1 empty:hidden" {@attach roving.container}>
	{#each chronological as message (message.messageId)}
		{@const isOut = message.senderId === conversationState.ourProfileId}
		{@const delivered = message.status === "sent"}
		{@const live = conversationState.kept === null}
		{@const layout = layoutByMessageId.get(message.messageId)}
		{@const indexInStack = layout?.indexInStack ?? 0}
		{@const stackLength = layout?.stackLength ?? 1}
		{@const dayStart = layout?.dayStart}
		{@const isRead =
			isOut &&
			message.messageId === conversationState.messages[0]?.messageId
				? conversationState.lastReadTimestamp === message.timestamp
				: null}
		{@const album =
			delivered && live && extra("stopSharing")
				? albumAccessOf({
						message,
						ourProfileId: conversationState.ourProfileId,
						peerProfileId:
							conversationState.profile?.profileId ?? null,
					})
				: null}
		{@const received =
			delivered && live && extra("albumsTab")
				? receivedAlbumOf({
						message,
						ourProfileId: conversationState.ourProfileId,
					})
				: null}
		{@const saving =
			delivered && live
				? savingOf({
						message,
						peer: conversationState.profile,
						ourProfileId: conversationState.ourProfileId,
					})
				: null}
		<Message
			{message}
			found={message.messageId === foundMessageId}
			senderName={nameFor(
				conversationState.profile?.profileId,
				conversationState.profile?.name,
			)}
			rovingItem={roving.item(message.messageId)}
			{isOut}
			{indexInStack}
			{stackLength}
			{dayStart}
			status={message.status}
			outOfReach={message.sendError instanceof ProfileOutOfReachError}
			{isRead}
			onVisible={!isOut
				? () => {
						seenMessageIds.add(message.messageId);
						conversationState.reportRead(message);
					}
				: undefined}
			onDelete={message.status === "pending" || !live
				? undefined
				: ({ fromKeyboard }) => deleteForMe({ message, fromKeyboard })}
			onReply={delivered && live && !message.unsent
				? () => conversationState.setReplyTo(message)
				: undefined}
			onReport={!isOut && live && conversationState.profile
				? () => {
						reportProfileId =
							conversationState.profile?.profileId ?? null;
						reportOpen = reportProfileId !== null;
					}
				: undefined}
			canReact={live}
			onReact={async (reactionType: number) => {
				try {
					await conversationState.reactTo({
						messageId: message.messageId,
						reactionType,
					});
				} catch (error) {
					console.error(error);
					showErrorToast({
						label: t("chat.messages.errors.reactFailed"),
						error,
					});
				}
			}}
			onUnsend={isOut && live && delivered && !message.unsent
				? () => void requestUnsend(message.messageId)
				: undefined}
			onStopSharing={album?.shared
				? () =>
						void setAlbumShared({
							albumId: album.albumId,
							shared: false,
						})
				: undefined}
			onSaveAll={saving && !isOut && extra("saveFromChats")
				? () => (thisChat.asking = true)
				: undefined}
			onAddDetails={isOut || message.unsent || !extra("details")
				? undefined
				: (text) => {
						detailsFromChat.quote = text;
						void goto(detailsHref(message.senderId));
					}}
			onLeaveAlbum={received && !sharedWithUs.hasLeft(received.albumId)
				? () => void leave(received)
				: undefined}
			onShareAgain={album && !album.shared
				? () =>
						void setAlbumShared({
							albumId: album.albumId,
							shared: true,
							limit: album.limit,
						})
				: undefined}
			{saving}
			onRetry={conversationState.resendable(message.messageId)}
			onCopyError={message.status === "error"
				? () => void promptCopyError(message.sendError).catch(() => {})
				: undefined}
		/>
	{/each}
</div>

{#if reportProfileId !== null}
	<ReportSheet
		bind:open={reportOpen}
		target={{ kind: "message", profileId: reportProfileId }}
	/>
{/if}
