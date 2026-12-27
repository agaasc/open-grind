<script lang="ts">
	import VaultIcon from "phosphor-svelte/lib/VaultIcon";

	import SaveFromChats from "#lib/components/vault/SaveFromChats.svelte";
	import { t } from "#lib/i18n/index.ts";
	import { thisChat } from "#lib/vault/this-chat.svelte.ts";
	import type { ConversationProfile } from "../conversation-state.svelte";

	let {
		conversationId,
		profile,
	}: { conversationId: string; profile: ConversationProfile } = $props();

	const chats = $derived([
		{
			...{ conversationId, profileId: profile.profileId },
			...{ name: profile.name ?? null, photo: null, lastActivity: 0 },
		},
	]);

	$effect(() => () => (thisChat.asking = false));
</script>

<button
	type="button"
	data-slot="save-from-chat-button"
	aria-label={t("added.vault.fromChats.titleOne")}
	onclick={() => (thisChat.asking = true)}
	class="me-2 grid size-12 shrink-0 place-items-center rounded-full"
>
	<VaultIcon class="size-7" />
</button>
<SaveFromChats one {chats} bind:open={thisChat.asking} />
