<script lang="ts">
	import type { Snippet } from "svelte";

	import SubpageScreen from "#lib/components/shared/SubpageScreen.svelte";
	import { subpages } from "#mymeets/subpages.ts";

	let { children }: { children?: Snippet } = $props();
</script>

<SubpageScreen routes={subpages} parent="/settings">
	{@render children?.()}
</SubpageScreen>
