<script lang="ts">
	import { goto } from "$app/navigation";
	import type { Snippet } from "svelte";

	import { meetsLock } from "#lib/meets/meets.svelte.ts";

	let { children }: { children: Snippet } = $props();

	// Locked or shaken: these pages belong to the tab, which asks again.
	$effect(() => {
		if (!meetsLock.open) void goto("/chat", { replaceState: true });
	});
</script>

{#if meetsLock.open}
	{@render children()}
{/if}
