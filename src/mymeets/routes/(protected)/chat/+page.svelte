<script lang="ts">
	import MeetsPage from "#og/(protected)/chat/meets/MeetsPage.svelte";
	import PersonBeside from "#og/(protected)/chat/meets/PersonBeside.svelte";
	import { t } from "#lib/i18n/index.ts";
	import PersonPage from "#mymeets/PersonPage.svelte";
	import TabScreen from "#mymeets/TabScreen.svelte";
</script>

<TabScreen title={t("added.meets.tab")} scrolls={false}>
	<MeetsPage />
	{#snippet side()}
		<PersonBeside class="px-6 pt-5 pb-nav-clear">
			{#snippet person(id)}<PersonPage personId={id} />{/snippet}
		</PersonBeside>
	{/snippet}
</TabScreen>
