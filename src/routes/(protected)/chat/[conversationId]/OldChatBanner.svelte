<script module lang="ts">
	import { SvelteSet } from "svelte/reactivity";

	/** Until the app is opened again. */
	const hidden = new SvelteSet<number>();
</script>

<script lang="ts">
	import XIcon from "phosphor-svelte/lib/XIcon";
	import { onMount } from "svelte";

	import { Button } from "#lib/components/ui/button/index.ts";
	import { t } from "#lib/i18n/index.ts";
	import { oldChatLink, oldChats } from "#lib/old-chats/old-chats.svelte.ts";
	import { currentPlatform } from "#lib/platform/os.ts";

	let {
		profileId,
		ourProfileId,
	}: { profileId: number; ourProfileId: number } = $props();

	const chat = $derived(
		oldChats
			.besides(ourProfileId)
			.find(
				(one) => one.profileId === profileId && one.messages.length > 0,
			),
	);

	onMount(() => {
		if (currentPlatform() !== "ios") return;
		oldChats.load().catch((error: unknown) => console.error(error));
	});
</script>

{#if chat && !hidden.has(profileId)}
	<div
		data-slot="old-chat-banner"
		class="pointer-events-auto flex items-center gap-1 rounded-2xl border border-border bg-popover ps-4 pe-1 text-sm shadow-lg"
	>
		<span class="min-w-0 flex-1">
			{t("added.oldChats.banner", { count: chat.messages.length })}
		</span>
		<a
			href={oldChatLink({ account: chat.account, id: chat.id })}
			class="flex min-h-11 shrink-0 items-center px-2 font-medium text-primary"
		>
			{t("added.oldChats.read")}
		</a>
		<Button
			variant="ghost"
			size="icon"
			aria-label={t("added.oldChats.hide")}
			onclick={() => hidden.add(profileId)}
		>
			<XIcon />
		</Button>
	</div>
{/if}
