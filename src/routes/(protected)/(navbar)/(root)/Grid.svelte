<script module lang="ts">
	let lastColumns: number | null = null;
</script>

<script lang="ts">
	import ClockIcon from "phosphor-svelte/lib/ClockIcon";
	import { page } from "$app/state";

	import { preferencesSnapshot } from "#lib/app-data/preferences.svelte.ts";
	import ApiErrorDisplay from "#lib/components/feedback/ApiErrorDisplay.svelte";
	import PagingSentinel from "#lib/components/shared/PagingSentinel.svelte";
	import { passesTextsFilter } from "#lib/chat/texts-filter.ts";
	import { textsFilter } from "#lib/chat/texts-filter-state.svelte.ts";
	import HistoryFilterEnd from "#lib/components/private-history/HistoryFilterEnd.svelte";
	import {
		isPastDistance,
		withinDistance,
	} from "#lib/grid/distance-filter.ts";
	import { setGridDistance } from "#lib/grid/grid-distance.ts";
	import { gridState } from "#lib/grid/grid-state.svelte.ts";
	import { cities, cityFilter } from "#lib/cities/cities.svelte.ts";
	import { NO_CITY, passesCityFilter } from "#lib/cities/model.ts";
	import { formatInteger } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import { visibleBand } from "#lib/platform/reveal-keyboard-focus.ts";
	import {
		filtersHistory,
		NO_HISTORY_FILTER,
		passesHistoryFilter,
	} from "#lib/private-history/history-filter.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import {
		repliesByProfile,
		textedProfiles,
	} from "#lib/private-history/texted.svelte.ts";
	import {
		gridColumns,
		RovingFocusState,
		type RovingKey,
	} from "#lib/util/roving-focus-state.svelte.ts";
	import { nearestScrollableAncestor } from "#lib/util/scroll.ts";
	import {
		readGridMetrics,
		virtualGrid,
	} from "#lib/util/virtual-grid.svelte.ts";
	import CityElsewhere from "./CityElsewhere.svelte";
	import DistanceEnd from "#lib/components/filters/distance/DistanceEnd.svelte";
	import EmptyGrid from "./EmptyGrid.svelte";
	import { revealedGridScrollTop } from "./grid-reveal";
	import GridCellSkeleton from "./GridCellSkeleton.svelte";
	import GridProfileMiniCard from "./GridProfileMiniCard.svelte";

	const PAGE_SKELETONS = 20;

	let { geohash }: { geohash: string } = $props();

	const revealedProfileId = gridState.revealProfileId;

	let gridElement: HTMLElement | null = $state(null);
	let wrapper: HTMLElement | null = null;

	const historyFilter = $derived(privateHistory.gridFilter);
	const byHistory = $derived(
		privateHistory.open && filtersHistory(historyFilter),
	);
	const textsChoice = $derived(textsFilter.grid);
	const cityChoice = $derived(cityFilter.grid);
	const distance = $derived(preferencesSnapshot().gridDistance ?? null);
	const filteringByList = $derived(
		byHistory || textsChoice !== null || cityChoice !== null,
	);
	const filtering = $derived(filteringByList || distance !== null);
	// Favorites do not come from near to far.
	const pastDistance = $derived(
		distance !== null &&
			!gridState.filters.current.isFavorite &&
			isPastDistance({
				profiles: gridState.profiles,
				metres: distance.metres,
			}),
	);
	const near = $derived(new Set(gridState.profiles.map(({ id }) => id)));
	const profiles = $derived.by(() => {
		if (!filtering) return gridState.profiles;
		const texted = textsChoice === null ? null : textedProfiles();
		const replies = textsChoice === null ? null : repliesByProfile();
		const within =
			distance === null
				? null
				: withinDistance({
						profiles: gridState.profiles,
						limit: distance,
					});
		return gridState.profiles.filter(
			(profile) =>
				(within?.has(profile.id) ?? true) &&
				passesTextsFilter({
					choice: textsChoice,
					replied: replies?.get(profile.id) ?? null,
					texted:
						(texted?.has(profile.id) ?? false) ||
						(profile.type === "rendered" &&
							profile.hasChattedInLast24Hrs),
				}) &&
				passesCityFilter({
					choice: cityChoice,
					cities: cities(),
					profileId: profile.id,
				}) &&
				(!byHistory ||
					passesHistoryFilter({
						filter: historyFilter,
						facts: privateHistory.factsOf(profile.id),
						favorite:
							profile.type === "rendered" && profile.isFavorite,
					})),
		);
	});
	// Without a stop, a filter that fits nobody would load the whole grid.
	const CHECK_AT_ONCE = 300;
	let checkedFrom = $state(0);
	$effect.pre(() => {
		if (
			filtering &&
			(historyFilter || textsChoice || cityChoice || distance)
		)
			checkedFrom = 0;
	});
	const hiddenByFilter = $derived(
		gridState.profiles.length - profiles.length,
	);
	const checkingPaused = $derived(
		pastDistance ||
			(filtering && hiddenByFilter - checkedFrom >= CHECK_AT_ONCE),
	);

	const empty = $derived(profiles.length === 0);
	const placeholding = $derived(empty && gridState.loading);
	const profileIds = $derived(profiles.map(({ id }) => id));
	const pendingSkeletons = $derived(
		gridState.paging.running ? PAGE_SKELETONS : 0,
	);
	const view = virtualGrid({
		grid: () => gridElement,
		count: () => profiles.length + pendingSkeletons,
	});
	const visibleProfiles = $derived(
		profiles.slice(view.startIndex, view.endIndex),
	);
	const visibleSkeletons = $derived(
		Math.max(0, view.endIndex - Math.max(view.startIndex, profiles.length)),
	);
	let columns = $state(lastColumns);
	const cells = $derived([
		...visibleProfiles.map((profile) => ({
			key: `profile-${profile.id}`,
			profile,
		})),
		...Array.from({ length: visibleSkeletons }, (_, index) => ({
			key: `pending-${index}`,
			profile: null,
		})),
	]);
	const rows = $derived.by(() => {
		if (columns === null) return [];
		const perRow = columns;
		const firstRow = Math.floor(view.startIndex / perRow);
		return Array.from(
			{ length: Math.ceil(cells.length / perRow) },
			(_, at) => {
				const rowCells = cells.slice(at * perRow, (at + 1) * perRow);
				return {
					index: firstRow + at,
					cells: rowCells,
					hasProfiles: rowCells.some(
						({ profile }) => profile !== null,
					),
				};
			},
		);
	});
	const rowCount = $derived.by(() => {
		if (
			gridState.paging.running ||
			(gridState.nextPage !== 0 && gridState.nextPage !== null)
		)
			return -1;
		return columns === null
			? undefined
			: Math.ceil(profiles.length / columns);
	});

	function sitsInsideBand(key: RovingKey): boolean {
		const index = profileIds.findIndex((profileId) => profileId === key);
		if (gridElement === null || index < 0) return false;
		const { columns, cellPx, gapPx } = readGridMetrics(gridElement);
		const band = visibleBand(nearestScrollableAncestor(gridElement));
		const top =
			gridElement.getBoundingClientRect().top +
			Math.floor(index / columns) * (cellPx + gapPx);
		return top >= band.top - 0.5 && top + cellPx <= band.bottom + 0.5;
	}

	if (revealedProfileId !== null) gridState.keyboardStop = revealedProfileId;

	const roving = new RovingFocusState({
		keys: () => profileIds,
		orientation: "grid",
		columns: () => (gridElement === null ? 1 : gridColumns(gridElement)),
		wrap: "rows",
		followScroll: "first-visible",
		restingKey: () => {
			const key = gridState.keyboardStop;
			return key !== null && sitsInsideBand(key) ? key : null;
		},
		pageRows: () => {
			if (gridElement === null) return 1;
			const { cellPx, gapPx } = readGridMetrics(gridElement);
			const band = visibleBand(nearestScrollableAncestor(gridElement));
			const rows = Math.floor(
				(band.bottom - band.top) / (cellPx + gapPx),
			);
			return cellPx > 0 ? Math.max(1, rows) : 1;
		},
		reveal: (index) => {
			const scroller =
				gridElement && nearestScrollableAncestor(gridElement);
			if (!(scroller instanceof HTMLElement)) return;
			scroller.scrollTop = revealedGridScrollTop({
				scroller,
				savedTop: scroller.scrollTop,
				index,
			});
		},
		openerScope: page.url.pathname,
		returnFocusTo: (opener) => revealedProfileId ?? opener,
		emptyFallback: () =>
			wrapper?.querySelector<HTMLElement>('[data-slot="empty"] button') ??
			null,
	});

	export function focusFirstCard(): void {
		void roving.focusFirst();
	}

	$effect(() => {
		if (roving.focusWithin && roving.activeKey !== null)
			gridState.keyboardStop = roving.activeKey;
	});

	$effect(() => {
		const grid = gridElement;
		if (grid === null) return;
		const measure = () => {
			const measured = Math.max(1, gridColumns(grid));
			lastColumns = measured;
			columns = measured;
		};
		measure();
		const resize = new ResizeObserver(measure);
		resize.observe(grid);
		return () => resize.disconnect();
	});

	$effect.pre(() => {
		gridState.load(geohash);
	});

	$effect(() => gridState.attachView());
</script>

<div
	bind:this={wrapper}
	{@attach roving.container}
	class="relative flex flex-1 flex-col"
>
	{#if cityChoice !== null && cityChoice !== NO_CITY && !empty}
		<h2 class="pb-2 font-semibold">
			{t("added.city.near", { total: formatInteger(profiles.length) })}
		</h2>
	{/if}
	{#if gridState.fromDevice && !empty}
		<p
			data-slot="grid-from-device"
			class="flex items-center gap-2 pb-2 text-sm text-muted-foreground"
		>
			<ClockIcon class="size-4.5 shrink-0" />
			{gridState.loading
				? t("added.savedProfiles.checking")
				: t("added.savedProfiles.notChecked")}
		</p>
	{/if}
	{#if empty && !gridState.loading && gridState.error}
		<div class="flex flex-1 p-4">
			<ApiErrorDisplay
				error={gridState.error}
				onRetry={() => gridState.retry()}
				class="m-auto"
			/>
		</div>
	{:else if empty && !gridState.loading && !gridState.paging.running}
		{#if !filtering}
			<EmptyGrid />
		{/if}
	{:else}
		<div
			bind:this={gridElement}
			data-slot="grid-cells"
			role={placeholding ? undefined : "grid"}
			aria-label={placeholding
				? undefined
				: t("shell.navBar.tabs.browse")}
			aria-rowcount={placeholding ? undefined : rowCount}
			class="photo-grid"
			style:padding-top="{view.paddingTopPx}px"
			style:padding-bottom="{view.paddingBottomPx}px"
			data-rows-above={view.hasRowsAbove || undefined}
			data-rows-below={view.hasRowsBelow || undefined}
		>
			{#if placeholding}
				{#each Array.from({ length: PAGE_SKELETONS })}
					<GridCellSkeleton />
				{/each}
			{:else}
				{#each rows as row (row.index)}
					<div
						role={row.hasProfiles ? "row" : undefined}
						aria-rowindex={row.hasProfiles
							? row.index + 1
							: undefined}
						class="row contents"
					>
						{#each row.cells as cell (cell.key)}
							{@const item = cell.profile}
							<div
								role={item === null ? undefined : "gridcell"}
								class="cell contents"
							>
								{#if item === null}
									<GridCellSkeleton />
								{:else if item.type === "rendered"}
									<GridProfileMiniCard
										{@attach roving.item(item.id)}
										id={item.id}
										displayName={item.displayName}
										distance={item.distance}
										unread={item.unread}
										onlineUntil={item.onlineUntil}
										isFavorite={item.isFavorite}
										isVisiting={item.isVisiting}
										hadRecentChat={item.hasChattedInLast24Hrs}
										rightNow={item.rightNow}
										saved={item.saved ?? null}
										medias={item.profilePhotosHashes?.map(
											(mediaHash) => ({ mediaHash }),
										) ?? []}
									/>
								{:else}
									<GridCellSkeleton
										{@attach roving.item(item.id)}
										role="link"
										aria-disabled="true"
										aria-busy="true"
										aria-label={t(
											"browse.grid.a11y.loadingProfile",
										)}
										onVisible={() => {
											gridState
												.resolveProfile(item.id)
												.catch((error) =>
													console.error(error),
												);
										}}
									/>
								{/if}
							</div>
						{/each}
					</div>
				{/each}
			{/if}
		</div>
	{/if}
	<div role="status" class="sr-only">
		{gridState.paging.running
			? t("browse.grid.a11y.loadingMore")
			: gridState.paging.failure
				? t("browse.grid.errors.loadMoreFailed")
				: ""}
	</div>
	{#if filtering && !gridState.loading && !gridState.error && (checkingPaused || gridState.nextPage === null)}
		{#if distance !== null && !filteringByList && (pastDistance || gridState.nextPage === null)}
			<DistanceEnd
				limit={distance}
				{empty}
				onchange={(limit) => void setGridDistance(limit)}
			/>
		{:else}
			<HistoryFilterEnd
				shown={profiles.length}
				checked={gridState.profiles.length}
				onmore={checkingPaused &&
				!pastDistance &&
				gridState.nextPage !== null
					? () => (checkedFrom = hiddenByFilter)
					: null}
				onclear={() => {
					privateHistory.gridFilter = NO_HISTORY_FILTER;
					textsFilter.grid = null;
					cityFilter.grid = null;
					if (distance !== null) void setGridDistance(null);
				}}
			/>
		{/if}
	{/if}
	{#if cityChoice !== null && cityChoice !== NO_CITY && !gridState.loading}
		<CityElsewhere choice={cityChoice} {near} />
	{/if}
	{#if gridState.nextPage !== 0 && gridState.nextPage !== null && !checkingPaused}
		{#if gridState.paging.failure}
			<ApiErrorDisplay
				error={gridState.paging.failure}
				onRetry={() => gridState.paging.retry()}
			/>
		{/if}
		<PagingSentinel
			paging={gridState.paging}
			class="pointer-events-none absolute inset-x-0 bottom-0 h-px"
		/>
	{/if}
</div>
