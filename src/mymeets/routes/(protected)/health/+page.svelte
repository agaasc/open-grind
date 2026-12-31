<script lang="ts">
	import HealthPage from "#og/(protected)/chat/health/HealthPage.svelte";
	import { t } from "#lib/i18n/index.ts";
	import TabScreen from "#mymeets/TabScreen.svelte";
	import { wide } from "#mymeets/wide.ts";
</script>

<TabScreen title={t("added.health.tab")} scrolls={false}>
	{#if wide.current}
		<div class="flex min-h-0 flex-1 px-2">
			<div class="min-w-0 flex-1 border-e">
				<HealthPage side="start" />
			</div>
			<div class="min-w-0 flex-1"><HealthPage side="end" /></div>
		</div>
	{:else}
		<HealthPage />
	{/if}
</TabScreen>
