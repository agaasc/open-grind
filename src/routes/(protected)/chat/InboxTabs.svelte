<script lang="ts">
	import { albumFeed } from "#lib/albums/album-feed.svelte.ts";
	import { extra } from "#lib/extras/extras.svelte.ts";
	import { healthLock } from "#lib/health/health.svelte.ts";
	import { formatInteger } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import { isMyMeets } from "#lib/mymeets/here.ts";
	import {
		inbox,
		type InboxPage,
		meetsLock,
	} from "#lib/meets/meets.svelte.ts";

	$effect(() => {
		if (extra("albumsTab")) void albumFeed.check();
	});

	const NAMES = {
		chats: "added.albumFeed.chats",
		albums: "added.albumFeed.albums",
		meets: "added.meets.tab",
		health: "added.health.tab",
	} as const;

	function show(page: InboxPage) {
		inbox.page = page;
		// Face ID right away, once. The button asks again when it said no.
		if (page === "meets" && !meetsLock.open)
			meetsLock.unlockIfSetUp().catch((error: unknown) => {
				console.warn("Meets stays locked", error);
			});
		if (page === "health")
			healthLock.unlock().catch((error: unknown) => {
				console.warn("Health stays locked", error);
			});
	}
</script>

{#if inbox.pages.length > 1 && !isMyMeets}
	<div
		role="group"
		aria-label={t("added.albumFeed.pages")}
		data-slot="inbox-tabs"
		class="mb-1 flex shrink-0 gap-1 rounded-full bg-secondary p-1"
	>
		{#each inbox.pages as page (page)}
			<button
				type="button"
				aria-pressed={inbox.page === page}
				onclick={() => show(page)}
				class="flex min-h-10 flex-1 items-center justify-center gap-2 rounded-full text-sm font-medium text-muted-foreground aria-pressed:bg-background aria-pressed:text-foreground"
			>
				{t(NAMES[page])}
				{#if page === "albums" && albumFeed.newCount > 0}
					{@const count = formatInteger(albumFeed.newCount)}
					{@const text = t("added.albumFeed.new", { number: count })}
					<span
						role="img"
						aria-label={text}
						class="rounded-full bg-primary px-2 py-0.5 text-xs font-semibold whitespace-nowrap text-primary-foreground"
					>
						{inbox.pages.length > 3 ? count : text}
					</span>
				{/if}
			</button>
		{/each}
	</div>
{/if}
