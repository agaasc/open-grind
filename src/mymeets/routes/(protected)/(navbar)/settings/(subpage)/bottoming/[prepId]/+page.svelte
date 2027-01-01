<script lang="ts">
	import PrepPage from "#lib/components/health/bottoming/PrepPage.svelte";

	const { params }: { params: { prepId: string } } = $props();
</script>

{#key params.prepId}
	<PrepPage prepId={params.prepId} />
{/key}
