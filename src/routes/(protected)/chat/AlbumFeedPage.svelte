<script lang="ts">
	import XIcon from "phosphor-svelte/lib/XIcon";
	import { toast } from "svelte-sonner";

	import { signedInProfileIdSnapshot } from "#lib/api/current-session.ts";
	import * as AlertDialog from "#lib/components/ui/alert-dialog/index.ts";
	import { formatInteger } from "#lib/i18n/format.ts";
	import { dismissOnBackGesture } from "#lib/platform/back-gesture-event.svelte.ts";
	import { SelectionSet } from "#lib/util/selection.svelte.ts";
	import { showErrorToast } from "#lib/api/error-toast.ts";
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

	const selection = new SelectionSet<number>();
	let selecting = $state(false);
	let asking = $state(false);
	let removing = $state(false);

	function stopSelecting() {
		selecting = false;
		selection.clear();
	}

	dismissOnBackGesture({
		active: () => selecting && !asking,
		dismiss: stopSelecting,
	});

	async function removeAccess() {
		const ourProfileId = signedInProfileIdSnapshot();
		const albumIds = selection.values();
		if (ourProfileId === null || removing || albumIds.length === 0) return;
		removing = true;
		const id = "leave-albums";
		const total = formatInteger(albumIds.length);
		try {
			const { removed, failed, error } = await albumFeed.leave({
				...{ albumIds, ourProfileId },
				onProgress: (done) =>
					void toast.loading(
						t("added.albumFeed.removing", {
							done: formatInteger(done + 1),
							total,
						}),
						{ id },
					),
			});
			if (removed > 0)
				toast.success(t("added.albumFeed.removed", { count: removed }));
			const label = t("added.albumFeed.notRemoved", { count: failed });
			if (failed > 0 && error !== null) showErrorToast({ label, error });
			else if (failed > 0) toast.warning(label);
		} finally {
			toast.dismiss(id);
			removing = false;
			stopSelecting();
		}
	}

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
	const firstShown = $derived(
		groups.findIndex(({ albums }) => albums.length > 0),
	);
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
				{#if selecting}
					<Button
						size="icon"
						variant="ghost"
						class="size-10 shrink-0"
						disabled={removing}
						aria-label={t("added.albumFeed.stopSelecting")}
						onclick={stopSelecting}
					>
						<XIcon class="size-5" />
					</Button>
					<span class="flex-1 self-center truncate font-medium">
						{t("added.albumFeed.selected", {
							count: selection.size,
						})}
					</span>
					<Button
						variant="ghost"
						class="h-10 shrink-0"
						disabled={removing}
						onclick={() => {
							for (const { albumId } of albumFeed.albums)
								selection.add(albumId);
						}}
					>
						{t("added.albumFeed.selectAll")}
					</Button>
					<Button
						variant="destructive"
						class="h-10 shrink-0"
						disabled={removing || selection.size === 0}
						onclick={() => (asking = true)}
					>
						{t("added.albumFeed.remove")}
					</Button>
				{/if}
				{#each selecting ? [] : FILTERS as filter (filter)}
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
				{#if !selecting}
					<InboxTabs />
				{/if}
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
					{#each groups as { title, albums }, index (title)}
						{#if albums.length > 0}
							<div class="flex min-h-10 items-center gap-2 px-1">
								<h2 class="flex-1 text-sm font-semibold">
									{title}
								</h2>
								{#if !selecting && index === firstShown}
									<Button
										variant="ghost"
										onclick={() => (selecting = true)}
									>
										{t("added.albumFeed.select")}
									</Button>
								{/if}
							</div>
							<ul class="grid grid-cols-3 gap-x-2 gap-y-3">
								{#each albums as album (album.albumId)}
									<li class="min-w-0">
										<AlbumFeedTile
											{album}
											selected={selecting
												? selection.has(album.albumId)
												: null}
											onselect={() =>
												selection.toggle(album.albumId)}
										/>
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

<AlertDialog.Root bind:open={asking}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>
				{t("added.albumFeed.removeDialog.title", {
					count: selection.size,
				})}
			</AlertDialog.Title>
			<AlertDialog.Description>
				{t("added.albumFeed.removeDialog.description")}
			</AlertDialog.Description>
		</AlertDialog.Header>
		<AlertDialog.Footer>
			<AlertDialog.Cancel size="lg" data-autofocus>
				{t("common.actions.cancel")}
			</AlertDialog.Cancel>
			<AlertDialog.Action
				variant="destructive"
				size="lg"
				onclick={() => {
					asking = false;
					void removeAccess();
				}}
			>
				{t("added.albumFeed.removeDialog.action")}
			</AlertDialog.Action>
		</AlertDialog.Footer>
	</AlertDialog.Content>
</AlertDialog.Root>
