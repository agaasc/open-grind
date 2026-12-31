<script lang="ts">
	import { extra } from "#lib/extras/extras.svelte.ts";
	import { untrack } from "svelte";

	import { getConversations } from "#lib/chat/conversations-context.svelte.ts";
	import { childSafetyReportShown } from "#lib/components/report/child-safety.ts";
	import ChildSafetyReportButton from "#lib/components/report/ChildSafetyReportButton.svelte";
	import ReportSheet from "#lib/components/report/ReportSheet.svelte";
	import PageTitle from "#lib/components/shared/PageTitle.svelte";
	import * as Card from "#lib/components/ui/card/index.ts";
	import { nameFor } from "#lib/details/details.svelte.ts";
	import { t } from "#lib/i18n/index.ts";
	import { setScreenLeaving } from "#lib/platform/back-gesture-event.svelte.ts";
	import { followSoftKeyboard } from "#lib/platform/keyboard-follow.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import type { MessageDraft } from "#lib/model/messaging/messages.ts";
	import ChatNavBar from "./conversation-nav-bar/ConversationNavBar.svelte";
	import {
		ConversationState,
		setConversationState,
	} from "./conversation-state.svelte";
	import MessageComposer from "./message-composer/MessageComposer.svelte";
	import ConversationMessages from "./messages/ConversationMessages.svelte";
	import ChatSuggestions from "./ChatSuggestions.svelte";
	import MeetSuggestions from "./MeetSuggestions.svelte";
	import OldChatBanner from "./OldChatBanner.svelte";
	import SharedAlbums from "./shared-albums/SharedAlbums.svelte";

	let {
		conversationId,
		ourProfileId,
		leaving = false,
	}: {
		conversationId: string;
		ourProfileId: number;
		leaving?: boolean;
	} = $props();

	setScreenLeaving(() => leaving);

	const conversations = getConversations();

	let conversationState = $state(
		untrack(
			() =>
				new ConversationState({
					conversationId,
					ourProfileId,
					conversations,
				}),
		),
	);

	$effect(() => {
		const id = conversationId;
		const profileId = ourProfileId;
		if (leaving) return;

		const state = untrack(() => {
			if (
				id !== conversationState.conversationId ||
				profileId !== conversationState.ourProfileId ||
				conversationState.destroyed
			) {
				const next = new ConversationState({
					conversationId: id,
					ourProfileId: profileId,
					conversations,
				});
				conversationState = next;
				return next;
			}
			return conversationState;
		});

		return () => state.destroy();
	});

	setConversationState(() => conversationState);

	/** The chat whose albums are shown. */
	let albumsOf = $state<string | null>(null);
	let composerHeight = $state(0);
	let childSafetyReportOpen = $state(false);
	let composer = $state<ReturnType<typeof MessageComposer>>();
</script>

{#if !leaving}
	<PageTitle
		page={nameFor(
			conversationState.profile?.profileId,
			conversationState.profile?.name,
		) ?? t("chat.conversation.navBar.a11y.navigation")}
	/>
{/if}
<ChatNavBar onalbums={() => (albumsOf = conversationState.conversationId)} />
<Card.Content
	class="relative flex min-h-0 flex-1 flex-col p-0"
	{@attach followSoftKeyboard}
>
	{#if childSafetyReportShown() && conversationState.profile}
		{@const profileId = conversationState.profile.profileId}
		<div
			data-slot="child-safety-bar"
			class="absolute inset-x-0 top-(--chat-header-height) z-10 px-4 pt-2"
		>
			<ChildSafetyReportButton
				onclick={() => (childSafetyReportOpen = true)}
			/>
		</div>
		<ReportSheet
			bind:open={childSafetyReportOpen}
			target={{ kind: "message", profileId }}
			initialReason="UNDERAGE"
		/>
	{/if}
	{#if conversationState.profile}
		{@const { profileId } = conversationState.profile}
		<div
			class="pointer-events-none absolute inset-x-0 top-(--chat-header-height) z-10 flex flex-col gap-2 px-4 pt-2"
		>
			<OldChatBanner {profileId} {ourProfileId} />
			{#snippet details(
				profile: NonNullable<typeof conversationState.profile>,
			)}
				{#if extra("chatDetails")}
					<ChatSuggestions {profile} {ourProfileId} />
				{/if}
			{/snippet}
			{#if !leaving}
				{@const { profile } = conversationState}
				{#if extra("meets") && privateHistory.open && privateHistory.settings.showInChats}
					<MeetSuggestions
						owner={{
							profileId,
							name: profile.name || null,
							photo: profile.mediaHash ?? null,
						}}
					>
						{@render details(profile)}
					</MeetSuggestions>
				{:else}
					{@render details(profile)}
				{/if}
			{/if}
		</div>
	{/if}
	<ConversationMessages
		{composerHeight}
		lockHintShowing={composer?.lockHintShowing() ?? false}
	/>
	<MessageComposer
		bind:this={composer}
		conversationId={conversationState.conversationId}
		onSend={(drafts: MessageDraft[]) => conversationState.send(drafts)}
		disabled={conversationState.loading ||
			conversationState.error !== null ||
			conversationState.kept !== null}
		replyTo={conversationState.replyTo}
		onCancelReply={() => conversationState.clearReplyTo()}
		{leaving}
		bind:height={composerHeight}
	/>
</Card.Content>
{#if albumsOf === conversationState.conversationId && conversationState.profile && !leaving}
	<SharedAlbums
		profileId={conversationState.profile.profileId}
		name={nameFor(
			conversationState.profile.profileId,
			conversationState.profile.name,
		)}
		onclose={() => (albumsOf = null)}
	/>
{/if}
