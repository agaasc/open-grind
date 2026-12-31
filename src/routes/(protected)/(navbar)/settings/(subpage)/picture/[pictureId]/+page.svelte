<script lang="ts">
	import PicturePage from "#lib/components/private-history/PicturePage.svelte";

	const { params }: import("./$types").PageProps = $props();
</script>

{#key params.pictureId}
	<PicturePage pictureId={params.pictureId} />
{/key}
