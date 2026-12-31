<script lang="ts">
	import type { Snippet } from "svelte";

	import PageStack from "#og/(protected)/(navbar)/settings/page-stack/PageStack.svelte";

	let { children }: { children?: Snippet } = $props();
</script>

<PageStack scope="/settings">
	{@render children?.()}
</PageStack>
