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
	import { getConversations } from "#lib/chat/conversations-context.svelte.ts";
	import { byPerson } from "#lib/albums/by-person.ts";
	import { linkedProfiles } from "#lib/private-history/linked-profile.ts";
	import { restoreScrollOnce } from "#lib/util/scroll-restore.svelte.ts";
	import { scrollsToTopOnStatusBarTap } from "#lib/platform/status-bar-tap.ts";
	import { topChrome } from "#lib/util/screen-chrome.svelte.ts";
	import AlbumFeedPerson from "./AlbumFeedPerson.svelte";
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
	restoreScrollOnce({
		container: () => container,
		state: {
			get loading() {
				return !albumFeed.loaded;
			},
			error: null,
			get scrollY() {
				return albumFeed.scrollY;
			},
		},
	});

	const knownOf = $derived(linkedProfiles());
	const conversations = getConversations();
	const inboxPhotos = $derived(
		new Map(
			conversations.entries.flatMap(({ data }) =>
				data.participants.map(
					({ profileId, primaryMediaHash }) =>
						[profileId, primaryMediaHash] as const,
				),
			),
		),
	);
	const people = $derived(byPerson(albumFeed.albums));
	const hasNew = (albums: (typeof people)[number]) =>
		albums.some((album) => albumFeed.isNew(album));
	const groups = $derived([
		{ title: t("added.albumFeed.newOnes"), people: people.filter(hasNew) },
		{
			title: t("added.albumFeed.all"),
			people: people.filter((albums) => !hasNew(albums)),
		},
	]);
	const firstShown = $derived(
		groups.findIndex((group) => group.people.length > 0),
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
			{@attach scrollsToTopOnStatusBarTap}
			onscroll={() => (albumFeed.scrollY = container?.scrollTop ?? 0)}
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
					{#each Array(3)}
						<Skeleton class="h-12 w-40 rounded-full" />
						<div class="grid grid-cols-3 gap-2">
							<Skeleton class="aspect-3/4 w-full rounded-xl" />
						</div>
					{/each}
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
					{#each groups as group, index (group.title)}
						{#if group.people.length > 0}
							<div class="flex min-h-10 items-center gap-2 px-1">
								<h2 class="flex-1 text-sm font-semibold">
									{group.title}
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
							{#each group.people as albums (albums[0]?.ownerProfileId)}
								<AlbumFeedPerson
									{albums}
									known={knownOf(
										albums[0]?.ownerProfileId ?? 0,
									)}
									photo={inboxPhotos.get(
										albums[0]?.ownerProfileId ?? 0,
									)}
									selection={selecting ? selection : null}
								/>
							{/each}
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
