<script lang="ts">
	import StayPage from "#lib/components/private-history/StayPage.svelte";
	import RequireOpen from "../../history/RequireOpen.svelte";

	const { params }: import("./$types").PageProps = $props();
</script>

<RequireOpen>
	{#key params.planId}
		<StayPage planId={params.planId} />
	{/key}
</RequireOpen>
