<script lang="ts">
	import { untrack } from "svelte";
	import type { Attachment } from "svelte/attachments";

	import { edgeGap } from "#lib/components/feedback/refresh/scroll-geometry.ts";
	import { preferencesSnapshot } from "#lib/app-data/preferences.svelte.ts";
	import { cities, cityFilter } from "#lib/cities/cities.svelte.ts";
	import { NO_CITY, usedCities } from "#lib/cities/model.ts";
	import { textsChoices } from "#lib/chat/texts-filter.ts";
	import { textsFilter } from "#lib/chat/texts-filter-state.svelte.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import TastesFilter from "#lib/components/private-history/TastesFilter.svelte";
	import ChoiceChips from "#lib/components/private-history/ChoiceChips.svelte";
	import AgeFilter from "#lib/components/filters/age/AgeFilterField.svelte";
	import FilterBoolean from "#lib/components/filters/FilterBoolean.svelte";
	import GridDistanceField from "#lib/components/filters/distance/GridDistanceField.svelte";
	import GendersFilter from "#lib/components/filters/GendersFilter.svelte";
	import HeightFilter from "#lib/components/filters/HeightFilter.svelte";
	import { optionFilters } from "#lib/components/filters/option-filters.ts";
	import OptionFilter from "#lib/components/filters/OptionFilter.svelte";
	import PhotosFilter from "#lib/components/filters/PhotosFilter.svelte";
	import PositionFilter from "#lib/components/filters/position/PositionFilterField.svelte";
	import TagsFilter from "#lib/components/filters/TagsFilter.svelte";
	import WeightFilter from "#lib/components/filters/WeightFilter.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import * as Sheet from "#lib/components/ui/sheet/index.ts";
	import { setGridDistance } from "#lib/grid/grid-distance.ts";
	import { gridState } from "#lib/grid/grid-state.svelte.ts";
	import { t } from "#lib/i18n/index.ts";
	import { dismissOnBackGesture } from "#lib/platform/back-gesture-event.svelte.ts";
	import { deepEqual } from "#lib/util/deep-equal.ts";

	let { open = $bindable() }: { open: boolean } = $props();

	let filters = $state(gridState.filters.snapshot());
	const setDistance = () => preferencesSnapshot().gridDistance ?? null;
	let distance = $state.raw(untrack(setDistance));
	let texts = $state.raw(textsFilter.grid);
	let city = $state.raw(cityFilter.grid);
	let history = $state.raw(privateHistory.gridFilter);
	const used = $derived(open ? usedCities(cities()) : []);

	$effect(() => {
		if (open) {
			filters = untrack(() => gridState.filters.snapshot());
			distance = untrack(setDistance);
			texts = untrack(() => textsFilter.grid);
			city = untrack(() => cityFilter.grid);
			history = untrack(() => privateHistory.gridFilter);
		}
	});

	let atTop = $state(true);
	let atBottom = $state(false);

	const trackScrollEdges: Attachment<HTMLElement> = (scroller) => {
		const classify = () => {
			const { scrollTop, scrollHeight, clientHeight } = scroller;
			atTop = scrollTop <= 0;
			atBottom = edgeGap(scrollHeight - clientHeight - scrollTop) <= 0;
		};
		classify();
		const resizes = new ResizeObserver(classify);
		resizes.observe(scroller);
		for (const column of scroller.children) resizes.observe(column);
		scroller.addEventListener("scroll", classify, { passive: true });
		return () => {
			resizes.disconnect();
			scroller.removeEventListener("scroll", classify);
			atTop = true;
			atBottom = false;
		};
	};

	dismissOnBackGesture({
		active: () => open,
		dismiss: () => {
			open = false;
		},
	});
</script>

{#snippet col1()}
	<FilterBoolean id="favorite" bind:checked={filters.isFavorite}>
		{t("common.filters.favorites")}
	</FilterBoolean>
	<FilterBoolean id="online" bind:checked={filters.isOnline}>
		{t("common.filters.online")}
	</FilterBoolean>
	<FilterBoolean id="right-now" bind:checked={filters.isRightNow}>
		{t("common.filters.rightNow")}
	</FilterBoolean>
	<FilterBoolean id="fresh" bind:checked={filters.isFresh}>
		{t("common.filters.fresh")}
	</FilterBoolean>
	<AgeFilter bind:checked={filters.ageEnabled} bind:value={filters.age} />
	<GridDistanceField bind:limit={distance} />
	<GendersFilter
		bind:checked={filters.genderEnabled}
		bind:value={filters.genders}
	/>
{/snippet}
{#snippet col2()}
	<PositionFilter
		bind:checked={filters.positionEnabled}
		bind:value={filters.positions}
	/>
	<PhotosFilter
		bind:checked={filters.photosEnabled}
		bind:value={filters.photos}
	/>
	<TagsFilter bind:checked={filters.tagsEnabled} bind:value={filters.tags} />
	{#if privateHistory.open}
		<TastesFilter
			filter={history}
			onChange={(changed) => (history = changed)}
		/>
	{/if}
{/snippet}
{#snippet col3()}
	<OptionFilter
		filter={optionFilters.tribes}
		bind:checked={filters.tribesEnabled}
		bind:value={filters.tribes}
	/>
	<OptionFilter
		filter={optionFilters.tribesImInto}
		bind:checked={filters.tribesImIntoEnabled}
		bind:value={filters.tribesImInto}
	/>
	<OptionFilter
		filter={optionFilters.bodyTypes}
		bind:checked={filters.bodyTypesEnabled}
		bind:value={filters.bodyTypes}
	/>
	<HeightFilter
		bind:checked={filters.heightEnabled}
		bind:value={filters.height}
	/>
	<WeightFilter
		bind:checked={filters.weightEnabled}
		bind:value={filters.weight}
	/>
	<OptionFilter
		filter={optionFilters.relationshipStatuses}
		bind:checked={filters.relationshipStatusesEnabled}
		bind:value={filters.relationshipStatuses}
	/>
	<OptionFilter
		filter={optionFilters.acceptNSFWPics}
		bind:checked={filters.acceptNSFWPicsEnabled}
		bind:value={filters.acceptNSFWPics}
	/>
	<OptionFilter
		filter={optionFilters.lookingFor}
		bind:checked={filters.lookingForEnabled}
		bind:value={filters.lookingFor}
	/>
	<OptionFilter
		filter={optionFilters.meetAt}
		bind:checked={filters.meetAtEnabled}
		bind:value={filters.meetAt}
	/>
	<section class="flex flex-col gap-2" data-slot="texts-filter">
		<h3 class="text-sm font-medium">{t("added.textsFilter.title")}</h3>
		<ChoiceChips
			label={t("added.textsFilter.title")}
			options={textsChoices.map((value) => ({
				value,
				name: t(`added.textsFilter.${value}`),
			}))}
			selected={texts === null ? [] : [texts]}
			onToggle={(value) => (texts = texts === value ? null : value)}
		/>
	</section>
	{#if used.length > 0}
		<section class="flex flex-col gap-2" data-slot="city-filter">
			<h3 class="text-sm font-medium">{t("added.city.title")}</h3>
			<ChoiceChips
				label={t("added.city.title")}
				options={[
					...used.map(({ key, city: { name } }) => ({
						value: key,
						name,
					})),
					{ value: NO_CITY, name: t("added.city.noCity") },
				]}
				selected={city === null ? [] : [city]}
				onToggle={(value) => (city = city === value ? null : value)}
			/>
		</section>
	{/if}
	<FilterBoolean
		id="havent-chatted-today"
		bind:checked={filters.haventChattedTodayEnabled}
	>
		{t("common.filters.haventChattedToday")}
	</FilterBoolean>
	<OptionFilter
		filter={optionFilters.healthPractices}
		bind:checked={filters.healthPracticesEnabled}
		bind:value={filters.healthPractices}
	/>
{/snippet}
<Sheet.Root bind:open>
	<Sheet.Content
		side="bottom"
		class="mt-(--safe-area-top) mb-(--safe-area-bottom) max-h-screen-safe"
	>
		<Sheet.Header
			class={[
				"border border-x-0 border-t-0 border-transparent p-4 transition-colors",
				{ "border-muted": !atTop },
			]}
		>
			<Sheet.Title>{t("browse.gridFilters.title")}</Sheet.Title>
		</Sheet.Header>
		<div
			class="flex max-h-full min-h-0 w-full flex-1 shrink gap-4 overflow-auto px-4 py-1 pb-4 *:flex-1 *:flex-col *:gap-4 **:break-inside-avoid max-lg:flex-col lg:gap-12"
			data-slot="grid-filters-scroller"
			{@attach trackScrollEdges}
		>
			<div class="flex max-w-full">
				{@render col1()}
			</div>
			<div class="flex max-w-full">
				{@render col2()}
			</div>
			<div class="flex max-w-full">
				{@render col3()}
			</div>
		</div>
		<Sheet.Footer
			class={[
				"border border-x-0 border-b-0 border-transparent p-4 transition-colors sm:items-end",
				{ "border-muted": !atBottom },
			]}
		>
			<Button
				type="submit"
				onclick={() => {
					gridState.filters.set(filters);
					textsFilter.grid = texts;
					cityFilter.grid = city;
					if (privateHistory.open)
						privateHistory.gridFilter = history;
					if (!deepEqual(distance, setDistance()))
						void setGridDistance(distance);
					open = false;
				}}
			>
				{t("browse.filters.apply")}
			</Button>
		</Sheet.Footer>
	</Sheet.Content>
</Sheet.Root>
