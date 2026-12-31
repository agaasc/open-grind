<script lang="ts">
	import HealthPage from "#og/(protected)/chat/health/HealthPage.svelte";
	import { t } from "#lib/i18n/index.ts";
	import TabScreen from "#mymeets/TabScreen.svelte";
</script>

<TabScreen title={t("added.health.tab")} scrolls={false}>
	<HealthPage />
</TabScreen>
