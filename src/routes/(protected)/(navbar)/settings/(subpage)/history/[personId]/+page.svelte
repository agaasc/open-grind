<script lang="ts">
	import RequireOpen from "../RequireOpen.svelte";
	import PersonDetails from "./PersonDetails.svelte";

	const { params }: import("./$types").PageProps = $props();
</script>

<RequireOpen>
	{#key params.personId}
		<PersonDetails personId={params.personId} />
	{/key}
</RequireOpen>
