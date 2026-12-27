<script lang="ts">
	import ChatTextIcon from "phosphor-svelte/lib/ChatTextIcon";

	import ComposerButton from "#lib/components/shared/ComposerButton.svelte";
	import { t } from "#lib/i18n/index.ts";
	import { getMessageComposerContext } from "../message-composer-context.svelte";

	let {
		onClick,
		ref = $bindable(null),
	}: { onClick: () => void; ref?: HTMLElement | null } = $props();

	const { disabled } = $derived(getMessageComposerContext()());
</script>

<ComposerButton
	bind:ref
	class="focus-ring-icon inset-s-[calc(--spacing(4.25)+var(--icon-unit)*5.5)] ps-(--icon-start) pe-1.5 [--icon-size:calc(var(--icon-unit)*5.5)] [--icon-start:--spacing(1.5)]"
	aria-label={t("added.phrases.title")}
	onclick={onClick}
	{disabled}
>
	{#snippet icon({ ...props })}
		<ChatTextIcon {...props} class="size-5.5" />
	{/snippet}
</ComposerButton>
