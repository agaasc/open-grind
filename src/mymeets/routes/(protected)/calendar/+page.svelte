<script lang="ts">
	import MeetingCalendar from "#og/(protected)/chat/meets/MeetingCalendar.svelte";
	import { t } from "#lib/i18n/index.ts";
	import TabScreen from "#mymeets/TabScreen.svelte";
	import { wide } from "#mymeets/wide.ts";
</script>

<TabScreen title={t("added.mymeets.tabs.calendar")} scrolls={!wide.current}>
	{#if wide.current}
		<MeetingCalendar wide />
	{:else}
		<div class="pt-4"><MeetingCalendar /></div>
	{/if}
</TabScreen>
