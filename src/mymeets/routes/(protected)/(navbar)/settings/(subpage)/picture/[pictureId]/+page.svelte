<script lang="ts">
	import PicturePage from "#lib/components/private-history/PicturePage.svelte";

	const { params }: { params: { pictureId: string } } = $props();
</script>

{#key params.pictureId}
	<PicturePage pictureId={params.pictureId} />
{/key}
