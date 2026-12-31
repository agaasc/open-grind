<script lang="ts">
	import type { ComponentProps } from "svelte";

	import Page from "#og/(protected)/(navbar)/settings/(subpage)/details/[profileId]/+page.svelte";

	const props: ComponentProps<typeof Page> = $props();
</script>

<Page {...props} />
