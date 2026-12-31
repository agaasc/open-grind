<script lang="ts">
	import PersonPage from "#mymeets/PersonPage.svelte";

	const { params }: { params: { personId: string } } = $props();
</script>

{#key params.personId}
	<PersonPage personId={params.personId} />
{/key}
