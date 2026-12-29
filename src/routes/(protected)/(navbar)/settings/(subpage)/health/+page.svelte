<script lang="ts">
	import { healthLock } from "#lib/health/health.svelte.ts";
	import { goBack } from "#lib/util/history.ts";
	import HealthSettings from "./HealthSettings.svelte";

	// Locked: this page belongs to the tab, which asks again.
	$effect(() => {
		if (!healthLock.open) goBack({ fallback: "/chat" });
	});
</script>

{#if healthLock.open}
	<HealthSettings />
{/if}
