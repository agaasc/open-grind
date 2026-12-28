<script lang="ts">
	import { extra } from "#lib/extras/extras.svelte.ts";
	import SlidersHorizontalIcon from "phosphor-svelte/lib/SlidersHorizontalIcon";

	import { genderFilterFlag } from "#lib/api/feature-flags-state.svelte.ts";
	import { preferencesSnapshot } from "#lib/app-data/preferences.svelte.ts";
	import AgeQuickFilter from "#lib/components/filters/age/AgeQuickFilter.svelte";
	import PositionQuickFilter from "#lib/components/filters/position/PositionQuickFilter.svelte";
	import { cities, cityFilter } from "#lib/cities/cities.svelte.ts";
	import { peopleForCity } from "#lib/cities/everyone.ts";
	import CityChip from "#lib/components/cities/CityChip.svelte";
	import CityForEveryone from "#lib/components/cities/CityForEveryone.svelte";
	import CityQuickFilter from "#lib/components/cities/CityQuickFilter.svelte";
	import { textsChoices } from "#lib/chat/texts-filter.ts";
	import { textsFilter } from "#lib/chat/texts-filter-state.svelte.ts";
	import TextsQuickFilter from "#lib/components/filters/TextsQuickFilter.svelte";
	import HistoryQuickFilter from "#lib/components/private-history/HistoryQuickFilter.svelte";
	import {
		closestMaxDistanceStep,
		maxDistanceLabel,
	} from "#lib/components/filters/distance/distance-steps.ts";
	import GridDistanceQuickFilter from "#lib/components/filters/distance/GridDistanceQuickFilter.svelte";
	import { quickFilterChips } from "#lib/components/filters/quick-filter-chips.svelte.ts";
	import QuickFilterButton from "#lib/components/filters/QuickFilterButton.svelte";
	import QuickFilterToggle from "#lib/components/filters/QuickFilterToggle.svelte";
	import { gridLimit, setGridDistance } from "#lib/grid/grid-distance.ts";
	import { gridState } from "#lib/grid/grid-state.svelte.ts";
	import { t } from "#lib/i18n/index.ts";
	import { filtersHistory } from "#lib/private-history/history-filter.ts";
	import { historyFilters } from "#lib/private-history/history-filter-state.svelte.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import { sentFilterKeysWithoutQuickFilter } from "./quick-filters";

	let {
		openFilters = $bindable(),
	}: { openFilters: { all: boolean; age: boolean; position: boolean } } =
		$props();

	const chips = quickFilterChips();

	let distanceOpen = $state(false);
	const units = $derived(preferencesSnapshot().units);
	const distance = $derived(gridLimit());
	let cityOpen = $state(false);
	let cityForAllOpen = $state(false);
	let textsOpen = $state(false);
	let historyOpen = $state(false);

	const filters = $derived(gridState.filters.current);
	const { ageEnabled, positionEnabled } = $derived(filters);
	const sheetOnlyFiltersSent = $derived(
		sentFilterKeysWithoutQuickFilter({
			filters,
			genderFilterFlag: genderFilterFlag(),
		}).length > 0,
	);
</script>

<QuickFilterButton
	active={sheetOnlyFiltersSent}
	label={t("browse.quickFilters.a11y.allFilters")}
	drawerOpen={openFilters.all}
	onclick={() => (openFilters.all = true)}
	{@attach chips.chip("all")}
>
	<SlidersHorizontalIcon />
</QuickFilterButton>
{#if extra("distance")}
	<QuickFilterButton
		active={distance !== null}
		drawerOpen={distanceOpen}
		onclick={() => (distanceOpen = true)}
		{@attach chips.chip("distance")}
	>
		{distance === null
			? t("common.filters.distance.label")
			: maxDistanceLabel({
					step: closestMaxDistanceStep({ ...distance, units }),
					units,
				})}
	</QuickFilterButton>
	<GridDistanceQuickFilter
		bind:open={distanceOpen}
		limit={distance}
		onapply={(limit) => void setGridDistance(limit)}
	/>
{/if}
{#if extra("replies")}
	<QuickFilterButton
		active={textsFilter.grid !== null}
		drawerOpen={textsOpen}
		onclick={() => (textsOpen = true)}
		{@attach chips.chip("texts")}
	>
		{t("added.textsFilter.title")}
	</QuickFilterButton>
	<TextsQuickFilter
		bind:open={textsOpen}
		choices={textsChoices}
		choice={textsFilter.grid}
		onapply={(choice) => (textsFilter.grid = choice)}
	/>
{/if}
{#if extra("city")}
	<QuickFilterButton
		active={cityFilter.grid !== null}
		drawerOpen={cityOpen}
		onclick={() => (cityOpen = true)}
		{@attach chips.chip("city")}
	>
		<CityChip choice={cityFilter.grid} />
	</QuickFilterButton>
	<CityQuickFilter
		bind:open={cityOpen}
		choice={cityFilter.grid}
		onapply={(choice) => (cityFilter.grid = choice)}
		onforall={() => (cityForAllOpen = true)}
		withoutCity={cityOpen
			? peopleForCity({ profiles: gridState.profiles, cities: cities() })
					.people.length
			: 0}
	/>
	<CityForEveryone bind:open={cityForAllOpen} profiles={gridState.profiles} />
{/if}
{#if privateHistory.open}
	<QuickFilterButton
		active={filtersHistory(historyFilters.grid)}
		drawerOpen={historyOpen}
		onclick={() => (historyOpen = true)}
		{@attach chips.chip("history")}
	>
		{t("added.private.filter.title")}
	</QuickFilterButton>
	<HistoryQuickFilter
		bind:open={historyOpen}
		filter={historyFilters.grid}
		onapply={(filter) => (historyFilters.grid = filter)}
	/>
{/if}
<QuickFilterButton
	active={ageEnabled}
	drawerOpen={openFilters.age}
	onclick={() => (openFilters.age = true)}
	{@attach chips.chip("age")}
>
	{t("common.filters.age.label")}
</QuickFilterButton>
<QuickFilterButton
	active={positionEnabled}
	drawerOpen={openFilters.position}
	onclick={() => (openFilters.position = true)}
	{@attach chips.chip("position")}
>
	{t("common.filters.position.label")}
</QuickFilterButton>
<div class="flex w-fit items-center">
	<QuickFilterToggle
		bind:pressed={
			() => filters.isOnline,
			(isOnline) => gridState.filters.set({ isOnline })
		}
		{@attach chips.chip("online")}
	>
		{t("common.filters.online")}
	</QuickFilterToggle>
	<QuickFilterToggle
		bind:pressed={
			() => filters.isRightNow,
			(isRightNow) => gridState.filters.set({ isRightNow })
		}
		{@attach chips.chip("rightNow")}
	>
		{t("common.filters.rightNow")}
	</QuickFilterToggle>
	<QuickFilterToggle
		bind:pressed={
			() => filters.isFresh,
			(isFresh) => gridState.filters.set({ isFresh })
		}
		{@attach chips.chip("fresh")}
	>
		{t("common.filters.fresh")}
	</QuickFilterToggle>
</div>

<AgeQuickFilter bind:open={openFilters.age} filters={gridState.filters} />
<PositionQuickFilter
	bind:open={openFilters.position}
	filters={gridState.filters}
/>
