<script lang="ts">
	import { albumFeed } from "#lib/albums/album-feed.svelte.ts";
	import ApiErrorDisplay from "#lib/components/feedback/ApiErrorDisplay.svelte";
	import DataRefreshControl from "#lib/components/feedback/DataRefreshControl.svelte";
	import QuickFilterToggle from "#lib/components/filters/QuickFilterToggle.svelte";
	import ProgressiveBlur from "#lib/components/shared/ProgressiveBlur.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import Skeleton from "#lib/components/ui/skeleton/skeleton.svelte";
	import { t } from "#lib/i18n/index.ts";
	import { topChrome } from "#lib/util/screen-chrome.svelte.ts";
	import AlbumFeedTile from "./AlbumFeedTile.svelte";
	import InboxTabs from "./InboxTabs.svelte";

	let {
		covered = false,
		class: className,
	}: { covered?: boolean; class?: import("svelte/elements").ClassValue } =
		$props();

	const FILTERS = ["onlyNew", "isFavorite", "isOnline", "onlyVideo"] as const;

	let container: HTMLDivElement | null = $state(null);
	const groups = $derived([
		{
			title: t("added.albumFeed.newOnes"),
			albums: albumFeed.albums.filter((album) => albumFeed.isNew(album)),
		},
		{
			title: t("added.albumFeed.all"),
			albums: albumFeed.albums.filter((album) => !albumFeed.isNew(album)),
		},
	]);
</script>

<div class="flex h-full w-full min-w-list-rail flex-col">
	<div class="relative flex min-h-0 flex-1 flex-col">
		<ProgressiveBlur
			direction="topToBottom"
			data-fixed-header
			class="absolute inset-x-0 top-0 z-10"
			bgClass="bg-linear-to-b from-background to-transparent"
			{@attach topChrome}
		>
			<div
				role="toolbar"
				aria-label={t("added.albumFeed.filters")}
				data-scroll-intent="x"
				class="scrollbar-thin flex min-h-10 gap-0.5 overflow-x-auto px-4 pt-4 pb-2"
			>
				{#each FILTERS as filter (filter)}
					<div class="flex w-fit items-center">
						<QuickFilterToggle
							bind:pressed={
								() => albumFeed.filters[filter],
								(on) => albumFeed.setFilters({ [filter]: on })
							}
						>
							{t(`added.albumFeed.filter.${filter}`)}
						</QuickFilterToggle>
					</div>
				{/each}
			</div>
		</ProgressiveBlur>
		{#if albumFeed.loaded}
			<DataRefreshControl
				container={covered ? null : container}
				updating={albumFeed.loading}
				failed={albumFeed.error !== null}
				position="top"
				onrefresh={() => void albumFeed.load()}
			/>
		{/if}
		<div
			bind:this={container}
			data-slot="album-feed"
			class={[
				"flex min-h-0 flex-1 scroll-pt-header-clear-15 flex-col gap-3 overflow-auto overscroll-contain px-4 pt-header-clear-15",
				className,
			]}
		>
			<div
				data-refresh-content
				class="min-h-overscrollable flex shrink-0 flex-col gap-3 pb-nav-clear"
			>
				<InboxTabs />
				{#if !albumFeed.loaded && albumFeed.error}
					<ApiErrorDisplay
						error={albumFeed.error}
						onRetry={() => void albumFeed.load()}
						class="m-auto"
					/>
				{:else if !albumFeed.loaded}
					<div class="grid grid-cols-3 gap-2">
						{#each Array(9)}
							<Skeleton class="aspect-3/4 w-full rounded-xl" />
						{/each}
					</div>
				{:else if albumFeed.albums.length === 0}
					<div
						class="flex flex-col items-center gap-4 py-10 text-center"
					>
						<p class="text-muted-foreground" role="status">
							{t(
								albumFeed.filtered
									? "added.albumFeed.noneFiltered"
									: "added.albumFeed.none",
							)}
						</p>
						{#if albumFeed.filtered}
							<Button
								variant="outline"
								onclick={() => albumFeed.clearFilters()}
							>
								{t("added.private.filter.clear")}
							</Button>
						{/if}
					</div>
				{:else}
					{#each groups as { title, albums } (title)}
						{#if albums.length > 0}
							<h2 class="px-1 text-sm font-semibold">{title}</h2>
							<ul class="grid grid-cols-3 gap-x-2 gap-y-3">
								{#each albums as album (album.albumId)}
									<li class="min-w-0">
										<AlbumFeedTile {album} />
									</li>
								{/each}
							</ul>
						{/if}
					{/each}
				{/if}
			</div>
		</div>
	</div>
</div>
