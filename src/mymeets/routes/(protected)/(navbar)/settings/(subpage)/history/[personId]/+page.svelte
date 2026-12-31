<script lang="ts">
	import PersonPage from "#mymeets/PersonPage.svelte";

	const { params }: { params: { personId: string } } = $props();
</script>

{#key params.personId}
	<div class="@container"><PersonPage personId={params.personId} /></div>
{/key}
