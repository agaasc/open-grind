<script lang="ts">
	import { goto } from "$app/navigation";
	import type { Snippet } from "svelte";

	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";

	let { children }: { children: Snippet } = $props();

	// Hidden by a shake or never shown: these pages do not exist then.
	$effect(() => {
		if (!privateHistory.open)
			void goto("/settings", { replaceState: true });
	});
</script>

{#if privateHistory.open}
	{@render children()}
{/if}
