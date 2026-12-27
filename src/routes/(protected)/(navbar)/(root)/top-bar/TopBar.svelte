<script lang="ts">
	import { extra, isOriginal } from "#lib/extras/extras.svelte.ts";
	import { preferencesSnapshot } from "#lib/app-data/preferences.svelte.ts";
	import CommandCenterTrigger from "#lib/components/command-center/CommandCenterTrigger.svelte";
	import QuickFiltersBar from "#lib/components/filters/QuickFiltersBar.svelte";
	import LocationChange from "#lib/components/location-chooser/LocationChange.svelte";
	import GridFilters from "../GridFilters.svelte";
	import BrowseSearchButton from "./BrowseSearchButton.svelte";
	import QuickFilters from "./QuickFilters.svelte";

	let openFilters = $state({ all: false, age: false, position: false });
</script>

<QuickFiltersBar>
	{#if extra("search")}
		<BrowseSearchButton />
	{/if}
	<LocationChange />
	<QuickFilters bind:openFilters />
	{#if isOriginal() || preferencesSnapshot().commandCenter}
		<CommandCenterTrigger />
	{/if}
</QuickFiltersBar>
<GridFilters bind:open={openFilters.all} />
