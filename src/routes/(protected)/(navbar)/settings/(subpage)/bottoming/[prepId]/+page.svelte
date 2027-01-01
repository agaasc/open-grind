<script lang="ts">
	import PrepPage from "#lib/components/health/bottoming/PrepPage.svelte";
	import { healthLock } from "#lib/health/health.svelte.ts";
	import { goBack } from "#lib/util/history.ts";

	const { params }: import("./$types").PageProps = $props();
	// Locked: this page belongs to the tab, which asks again.
	$effect(() => {
		if (!healthLock.open) goBack({ fallback: "/chat" });
	});
</script>

{#if healthLock.open}
	<PrepPage prepId={params.prepId} />
{/if}
