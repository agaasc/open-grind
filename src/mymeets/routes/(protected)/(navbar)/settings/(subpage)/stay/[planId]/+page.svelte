<script lang="ts">
	import StayPage from "#lib/components/private-history/StayPage.svelte";

	const { params }: { params: { planId: string } } = $props();
</script>

{#key params.planId}
	<StayPage planId={params.planId} />
{/key}
