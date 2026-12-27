<script lang="ts">
	import { preferencesSnapshot } from "#lib/app-data/preferences.svelte.ts";
	import DistanceEnd from "#lib/components/filters/distance/DistanceEnd.svelte";
	import { setGridDistance } from "#lib/grid/grid-distance.ts";
	import ApiErrorDisplay from "#lib/components/feedback/ApiErrorDisplay.svelte";
	import { RightNowPostReportState } from "#lib/components/report/right-now-post-report-state.svelte.ts";
	import RightNowPostReportSheet from "#lib/components/report/RightNowPostReportSheet.svelte";
	import Skeleton from "#lib/components/ui/skeleton/skeleton.svelte";
	import { holdFocusInPlace } from "#lib/platform/reveal-keyboard-focus.ts";
	import { observeIntersection } from "#lib/util/observe-intersection.ts";
	import { RovingFocusState } from "#lib/util/roving-focus-state.svelte.ts";
	import type { RightNowPostId } from "#lib/model/safety/reports.ts";
	import { looksDone, postsWithin } from "./distance";
	import DiscreetPostCard from "./DiscreetPostCard.svelte";
	import EmptyRightNowFeed from "./EmptyRightNowFeed.svelte";
	import type { RightNowFeedState } from "./right-now-feed-state.svelte";
	import RightNowPostCard from "./RightNowPostCard.svelte";

	let {
		feed,
		ourProfileId,
		ownPostId,
		ownPostUnderReview,
		joinable,
		onedit,
	}: {
		feed: RightNowFeedState;
		ourProfileId: number;
		ownPostId: RightNowPostId | null;
		ownPostUnderReview: boolean;
		joinable: boolean;
		onedit: (() => void) | null;
	} = $props();

	const limit = $derived(preferencesSnapshot().rightNowDistance ?? null);
	const byDistance = $derived(feed.filters.current.sort === "DISTANCE");
	const shown = $derived(
		postsWithin({ posts: feed.entries, limit, ownPostId, byDistance }),
	);
	const done = $derived(
		limit !== null &&
			(!feed.hasMore ||
				looksDone({
					...{ posts: feed.entries, shown },
					byDistance,
				})),
	);

	const report = new RightNowPostReportState();
	const posts = new RovingFocusState({
		keys: () => shown.map((item) => item.data.id),
		orientation: "vertical",
		cells: (item) => [
			...item.querySelectorAll<HTMLElement>("a[href], button"),
		],
		cellOnRowChange: "primary",
		openerScope: "/right-now",
	});

	let emptyFeed = $state<HTMLElement | null>(null);

	export function focusFirstPost(): void {
		void posts.focusFirst();
	}

	function refocusWhenReportedPostLeft(event: Event) {
		const reported = report.target;
		const stillListed =
			reported?.kind === "rightNowPost" &&
			shown.some((item) => item.data.id === reported.postId);
		if (stillListed) return;
		event.preventDefault();
		void posts.focus({ preventScroll: true }).then((landed) => {
			if (landed || emptyFeed === null) return;
			const release = holdFocusInPlace(emptyFeed);
			release();
		});
	}
</script>

{#if feed.loading}
	{#each Array(4)}
		<div class="flex gap-3 py-3">
			<Skeleton class="size-12 shrink-0 rounded-full" />
			<div class="flex min-w-0 flex-1 flex-col gap-2">
				<Skeleton class="h-6 w-3/4" />
				<Skeleton class="aspect-square w-full max-w-3xs rounded-xl" />
				<div class="flex items-center justify-between gap-2">
					<Skeleton class="h-5 w-1/3" />
					<Skeleton class="h-8 w-24 rounded-4xl" />
				</div>
			</div>
		</div>
	{/each}
{:else if feed.error && feed.entries.length === 0}
	<div class="flex flex-1">
		<ApiErrorDisplay
			error={feed.error}
			onRetry={() => feed.retry()}
			class="m-auto"
		/>
	</div>
{:else if feed.entries.length === 0}
	<div bind:this={emptyFeed} class="flex flex-1 flex-col">
		<EmptyRightNowFeed
			filters={feed.filters}
			ownPostRunning={ownPostId !== null}
			{joinable}
		/>
	</div>
{:else}
	<ul class="flex flex-col" {@attach posts.container}>
		{#each shown as item (item.data.id)}
			<li {@attach posts.item(item.data.id)}>
				{#if item.type === "right_now_post_v3" || item.type === "locked_post_v1"}
					<RightNowPostCard
						post={item.data}
						{ourProfileId}
						underReview={ownPostUnderReview}
						{onedit}
						onreport={() =>
							report.request({
								postId: item.data.id,
								profileId: item.data.profileId,
							})}
					/>
				{:else}
					<DiscreetPostCard
						post={item.data}
						own={item.data.id === ownPostId}
						onreport={item.data.id === ownPostId
							? null
							: () =>
									report.request({
										postId: item.data.id,
										profileId: null,
									})}
					/>
				{/if}
			</li>
		{/each}
	</ul>
	{#if limit !== null && done}
		<DistanceEnd
			{limit}
			empty={shown.length === 0}
			onchange={(next) => void setGridDistance(next, { rightNow: true })}
		/>
	{:else if feed.hasMore}
		<!-- Again after every page, also when all of it was too far away. -->
		{#key feed.entries.length}
			<div
				class="h-0"
				use:observeIntersection={{
					handle: () => feed.loadMore(),
					rootMargin: "400px",
				}}
			></div>
		{/key}
	{/if}
	<div data-slot="right-now-join-clearance" class="h-12 shrink-0"></div>
{/if}

<RightNowPostReportSheet
	{report}
	onCloseAutoFocus={refocusWhenReportedPostLeft}
/>
