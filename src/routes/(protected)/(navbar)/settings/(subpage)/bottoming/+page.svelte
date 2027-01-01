<script lang="ts">
	import AssistantSettings from "#lib/components/health/bottoming/AssistantSettings.svelte";
	import { healthLock } from "#lib/health/health.svelte.ts";
	import { goBack } from "#lib/util/history.ts";

	// Locked: this page belongs to the tab, which asks again.
	$effect(() => {
		if (!healthLock.open) goBack({ fallback: "/chat" });
	});
</script>

{#if healthLock.open}
	<AssistantSettings />
{/if}
