<script lang="ts">
	import { onMount } from "svelte";
	import { toast } from "svelte-sonner";

	import { describeArchiveError } from "#lib/archive/describe.ts";
	import { oldChats } from "#lib/old-chats/old-chats.svelte.ts";
	import { t } from "#lib/i18n/index.ts";
	import OldChatView from "./OldChatView.svelte";

	const { params, data }: import("./$types").PageProps = $props();

	const account = $derived(oldChats.account(Number(params.accountId)));
	const chat = $derived(
		account?.chats.find(({ id }) => id === params.chatId),
	);
	let loaded = $state(false);

	onMount(() => {
		oldChats
			.load()
			.catch((error: unknown) => {
				console.error(error);
				toast.error(describeArchiveError(error));
			})
			.finally(() => (loaded = true));
	});
</script>

{#if account && chat}
	{#key `${account.id} ${chat.id}`}
		<OldChatView {account} {chat} message={data.message} />
	{/key}
{:else if loaded}
	<p class="py-10 text-center text-muted-foreground">
		{t("added.oldChats.gone")}
	</p>
{/if}
