<script lang="ts">
	import { extra } from "#lib/extras/extras.svelte.ts";
	import StarIcon from "phosphor-svelte/lib/StarIcon";

	import QuickFilterButton from "#lib/components/filters/QuickFilterButton.svelte";
	import QuickFilterToggle from "#lib/components/filters/QuickFilterToggle.svelte";
	import { albumAccess } from "#lib/albums/album-access.svelte.ts";
	import { blockedChats } from "#lib/blocked-chats/blocked-chats.svelte.ts";
	import { cityFilter } from "#lib/cities/cities.svelte.ts";
	import CityChip from "#lib/components/cities/CityChip.svelte";
	import CityQuickFilter from "#lib/components/cities/CityQuickFilter.svelte";
	import { inboxTextsChoices } from "#lib/chat/texts-filter.ts";
	import { textsFilter } from "#lib/chat/texts-filter-state.svelte.ts";
	import TextsQuickFilter from "#lib/components/filters/TextsQuickFilter.svelte";
	import HistoryQuickFilter from "#lib/components/private-history/HistoryQuickFilter.svelte";
	import ProgressiveBlur from "#lib/components/shared/ProgressiveBlur.svelte";
	import { t } from "#lib/i18n/index.ts";
	import { filtersHistory } from "#lib/private-history/history-filter.ts";
	import { historyFilters } from "#lib/private-history/history-filter-state.svelte.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import { searchState } from "#lib/search/search-state.svelte.ts";
	import { RovingFocusState } from "#lib/util/roving-focus-state.svelte.ts";
	import { topChrome } from "#lib/util/screen-chrome.svelte.ts";
	import type { ConversationFilters } from "#lib/chat/conversation-filters.svelte.ts";
	import type { ConversationFilterValues } from "#lib/model/messaging/conversation-filters.ts";
	import SearchButton from "../search/SearchButton.svelte";
	import DistanceQuickFilter from "./DistanceQuickFilter.svelte";
	import PositionQuickFilter from "./PositionQuickFilter.svelte";

	let {
		filters,
		onchange,
		onsearch,
		hidden = false,
		locked = false,
	}: {
		filters: ConversationFilters;
		onchange: (values: Partial<ConversationFilterValues>) => void;
		onsearch: () => void;
		hidden?: boolean;
		locked?: boolean;
	} = $props();

	const CHIPS = $derived([
		...(extra("search") ? (["search"] as const) : []),
		"favorites",
		...(extra("replies") ? (["texts"] as const) : []),
		...(extra("city") ? (["city"] as const) : []),
		...(extra("albumAccess") ? (["albums"] as const) : []),
		...(extra("search") ? (["date"] as const) : []),
		...(extra("gone") ? (["blockedByUs", "blockedByThem"] as const) : []),
		...(privateHistory.open ? (["history"] as const) : []),
		"unread",
		"online",
		"rightNow",
		"distance",
		"position",
	] as const);

	const chips = new RovingFocusState({
		keys: () => CHIPS,
		orientation: "horizontal",
		wrap: "loop",
	});

	const values = $derived(filters.value);

	let open = $state({
		texts: false,
		city: false,
		history: false,
		distance: false,
		position: false,
	});
</script>

<ProgressiveBlur
	direction="topToBottom"
	data-fixed-header
	class="absolute inset-x-0 top-0 z-10"
	invisible={hidden}
	bgClass="bg-linear-to-b from-background to-transparent"
	inert={hidden}
	{@attach !hidden && topChrome}
>
	<div
		role="toolbar"
		aria-label={t("chat.filters.a11y.toolbar")}
		data-scroll-intent="x"
		class="scrollbar-thin flex gap-0.5 overflow-x-auto px-4 pt-4 pb-2"
		inert={locked}
		{@attach chips.container}
	>
		{#if extra("search")}
			<SearchButton onclick={onsearch} {@attach chips.item("search")} />
		{/if}
		<div class="flex w-fit items-center">
			<QuickFilterToggle
				aria-label={t("chat.filters.a11y.favoritesOnly")}
				bind:pressed={
					() => values.favorites,
					(favorites) => onchange({ favorites })
				}
				{@attach chips.item("favorites")}
			>
				<StarIcon weight={values.favorites ? "fill" : "bold"} />
			</QuickFilterToggle>
		</div>
		{#if extra("replies")}
			<QuickFilterButton
				active={textsFilter.inbox !== null}
				drawerOpen={open.texts}
				onclick={() => (open.texts = true)}
				{@attach chips.item("texts")}
			>
				{t("added.textsFilter.replies")}
			</QuickFilterButton>
		{/if}
		{#if extra("city")}
			<QuickFilterButton
				active={cityFilter.inbox !== null}
				drawerOpen={open.city}
				onclick={() => (open.city = true)}
				{@attach chips.item("city")}
			>
				<CityChip choice={cityFilter.inbox} />
			</QuickFilterButton>
		{/if}
		{#if extra("albumAccess")}
			<div class="flex w-fit items-center">
				<QuickFilterToggle
					bind:pressed={
						() => albumAccess.on, (on) => albumAccess.toggle(on)
					}
					{@attach chips.item("albums")}
				>
					{t("added.albumList.title")}
				</QuickFilterToggle>
			</div>
		{/if}
		{#if extra("search")}
			<QuickFilterButton
				active={false}
				drawerOpen={false}
				onclick={() => searchState.showByDate()}
				{@attach chips.item("date")}
			>
				{t("added.search.date.button")}
			</QuickFilterButton>
		{/if}
		{#if extra("gone")}
			<div class="flex w-fit items-center">
				{#each [["us", "blockedByUs"], ["them", "blockedByThem"]] as const as [by, chip] (by)}
					<QuickFilterToggle
						bind:pressed={
							() => blockedChats.choice === by,
							(on) => blockedChats.choose(on ? by : null)
						}
						{@attach chips.item(chip)}
					>
						{t(`added.blockedChats.${by}`)}
					</QuickFilterToggle>
				{/each}
			</div>
		{/if}
		{#if privateHistory.open}
			<QuickFilterButton
				active={filtersHistory(historyFilters.inbox)}
				drawerOpen={open.history}
				onclick={() => (open.history = true)}
				{@attach chips.item("history")}
			>
				{t("added.private.filter.title")}
			</QuickFilterButton>
		{/if}
		<div class="flex w-fit items-center">
			<QuickFilterToggle
				bind:pressed={
					() => values.unread, (unread) => onchange({ unread })
				}
				{@attach chips.item("unread")}
			>
				{t("chat.filters.unread")}
			</QuickFilterToggle>
			<QuickFilterToggle
				bind:pressed={
					() => values.online, (online) => onchange({ online })
				}
				{@attach chips.item("online")}
			>
				{t("common.filters.online")}
			</QuickFilterToggle>
			<QuickFilterToggle
				bind:pressed={
					() => values.rightNow, (rightNow) => onchange({ rightNow })
				}
				{@attach chips.item("rightNow")}
			>
				{t("common.filters.rightNow")}
			</QuickFilterToggle>
		</div>
		<QuickFilterButton
			active={values.distanceMetres !== null}
			drawerOpen={open.distance}
			onclick={() => (open.distance = true)}
			{@attach chips.item("distance")}
		>
			{t("common.filters.distance.label")}
		</QuickFilterButton>
		<QuickFilterButton
			active={values.positions.length > 0}
			drawerOpen={open.position}
			onclick={() => (open.position = true)}
			{@attach chips.item("position")}
		>
			{t("common.filters.position.label")}
		</QuickFilterButton>
	</div>
</ProgressiveBlur>

<TextsQuickFilter
	bind:open={open.texts}
	choices={inboxTextsChoices}
	choice={textsFilter.inbox}
	onapply={(choice) => (textsFilter.inbox = choice)}
/>
<CityQuickFilter
	bind:open={open.city}
	choice={cityFilter.inbox}
	onapply={(choice) => (cityFilter.inbox = choice)}
/>
<HistoryQuickFilter
	canHide
	bind:open={open.history}
	filter={historyFilters.inbox}
	onapply={(filter) => (historyFilters.inbox = filter)}
/>
<DistanceQuickFilter
	bind:open={open.distance}
	distanceMetres={values.distanceMetres}
	onapply={(distanceMetres) => onchange({ distanceMetres })}
/>
<PositionQuickFilter
	bind:open={open.position}
	positions={values.positions}
	onapply={(positions) => onchange({ positions })}
/>
