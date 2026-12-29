<script lang="ts">
	import LinkBreakIcon from "phosphor-svelte/lib/LinkBreakIcon";
	import LinkIcon from "phosphor-svelte/lib/LinkIcon";

	let { gone }: { gone: boolean } = $props();
</script>

<!-- The text beside it says the same. -->
<span
	data-slot="link-mark"
	data-gone={gone}
	aria-hidden="true"
	class={[
		"absolute -end-1.5 -bottom-1 grid size-5.5 place-items-center rounded-full border-2 border-background",
		gone
			? "bg-neutral-600 text-white"
			: "bg-primary text-primary-foreground",
	]}
>
	{#if gone}
		<LinkBreakIcon weight="bold" class="size-3" />
	{:else}
		<LinkIcon weight="bold" class="size-3" />
	{/if}
</span>
