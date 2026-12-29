<script lang="ts">
	import type { Snippet } from "svelte";

	import { meetsLock } from "#lib/meets/meets.svelte.ts";
	import { goBack } from "#lib/util/history.ts";

	let { children }: { children: Snippet } = $props();

	// Locked or shaken: these pages belong to the tab, which asks again.
	$effect(() => {
		if (!meetsLock.open) goBack({ fallback: "/chat" });
	});
</script>

{#if meetsLock.open}
	{@render children()}
{/if}
