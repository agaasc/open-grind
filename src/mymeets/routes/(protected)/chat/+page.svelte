<script lang="ts">
	import MeetsPage from "#og/(protected)/chat/meets/MeetsPage.svelte";
	import { t } from "#lib/i18n/index.ts";
	import TabScreen from "#mymeets/TabScreen.svelte";
</script>

<TabScreen title={t("added.meets.tab")} scrolls={false}>
	<MeetsPage />
</TabScreen>
