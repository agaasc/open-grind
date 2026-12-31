<script lang="ts">
	import PicturePage from "#lib/components/private-history/PicturePage.svelte";

	const { params }: { params: { pictureId: string } } = $props();
</script>

{#key params.pictureId}
	<div class="@container"><PicturePage pictureId={params.pictureId} /></div>
{/key}
