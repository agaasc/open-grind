<script lang="ts">
	import BackupSection from "#lib/components/archive/BackupSection.svelte";
	import SyncSection from "#lib/components/archive/SyncSection.svelte";
	import { currentPlatform } from "#lib/platform/os.ts";
</script>

{#if currentPlatform() === "ios"}
	<SyncSection />
{/if}
<BackupSection />
