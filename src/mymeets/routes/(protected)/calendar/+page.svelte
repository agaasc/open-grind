<script lang="ts">
	import MeetingCalendar from "#og/(protected)/chat/meets/MeetingCalendar.svelte";
	import { t } from "#lib/i18n/index.ts";
	import TabScreen from "#mymeets/TabScreen.svelte";
</script>

<TabScreen title={t("added.mymeets.tabs.calendar")}>
	<div class="pt-4"><MeetingCalendar /></div>
</TabScreen>
