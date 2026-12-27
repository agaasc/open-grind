<script lang="ts">
	import { t } from "#lib/i18n/index.ts";
	import Rich from "#lib/i18n/Rich.svelte";
	import { messageRef } from "./context";

	let {
		type,
		notKept = false,
	}: {
		type: string;
		/** A photo or something else that is not on this device. */
		notKept?: boolean;
	} = $props();

	const ref = messageRef();
</script>

{#snippet wireType()}<span translate="no">{type}</span>{/snippet}

<div
	class="w-full max-w-full rounded-lg bg-card p-2 text-center text-sm text-muted-foreground/30 contrast-more:text-muted-foreground"
	{@attach ref}
>
	{#if notKept}
		{t("added.oldChats.noText")}
	{:else}
		<Rich key="chat.message.unsupported" type={wireType} />
	{/if}
</div>
