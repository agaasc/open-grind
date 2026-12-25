<script lang="ts">
	import { t } from "#lib/i18n/index.ts";

	let {
		name,
		fallback,
		match = null,
		class: className,
	}: {
		name: string | null;
		fallback?: string;
		match?: import("#lib/search/match.ts").TextMatch | null;
		class?: import("svelte/elements").ClassValue;
	} = $props();
</script>

{#if name && match}
	<span class={className} translate="no"
		>{match.before}<mark class="bg-transparent font-bold text-primary"
			>{match.hit}</mark
		>{match.after}</span
	>
{:else if name}
	<span class={className} translate="no">{name}</span>
{:else}
	<span class={["font-normal tracking-tight italic", className]}
		>{fallback ?? t("common.someone")}</span
	>
{/if}
