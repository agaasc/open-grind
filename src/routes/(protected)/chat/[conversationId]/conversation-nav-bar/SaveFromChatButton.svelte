<script lang="ts">
	import VaultIcon from "phosphor-svelte/lib/VaultIcon";

	import { onMount } from "svelte";

	import SaveFromChats from "#lib/components/vault/SaveFromChats.svelte";
	import { chatCache } from "#lib/chat-cache/chat-cache.svelte.ts";
	import { sharedWithUs } from "#lib/chat/shared-with-us.svelte.ts";
	import { oldChats } from "#lib/old-chats/old-chats.svelte.ts";
	import { sentSomething } from "#lib/vault/chat-saver.svelte.ts";
	import { savableOldChats } from "#lib/vault/save-from-chats.svelte.ts";
	import { t } from "#lib/i18n/index.ts";
	import { thisChat } from "#lib/vault/this-chat.svelte.ts";
	import {
		type ConversationProfile,
		getConversationState,
	} from "../conversation-state.svelte";

	let {
		conversationId,
		profile,
	}: { conversationId: string; profile: ConversationProfile } = $props();

	const conversation = $derived(getConversationState()());
	const fromOld = $derived(savableOldChats(profile.profileId));
	/** An empty vault window helps nobody, so it waits for something of his. */
	const anything = $derived(
		fromOld.length > 0 ||
			sharedWithUs.by(profile.profileId).length > 0 ||
			sentSomething({
				messages: conversation.messages,
				profileId: profile.profileId,
				cached: chatCache()?.chat(conversationId),
			}),
	);

	const chats = $derived([
		{
			...{ conversationId, profileId: profile.profileId },
			...{ name: profile.name ?? null, photo: null, lastActivity: 0 },
		},
		...fromOld,
	]);

	onMount(() => {
		oldChats.load().catch((error: unknown) => console.error(error));
	});
	$effect(() => () => (thisChat.asking = false));
</script>

{#if anything}
	<button
		type="button"
		data-slot="save-from-chat-button"
		aria-label={t("added.vault.fromChats.titleOne")}
		onclick={() => (thisChat.asking = true)}
		class="me-2 grid size-12 shrink-0 place-items-center rounded-full"
	>
		<VaultIcon class="size-7" />
	</button>
{/if}
<SaveFromChats one {chats} bind:open={thisChat.asking} />
