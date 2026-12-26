<script lang="ts">
	import { albumFeed } from "#lib/albums/album-feed.svelte.ts";
	import { formatInteger } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";

	$effect(() => void albumFeed.check());
</script>

<div
	role="group"
	aria-label={t("added.albumFeed.pages")}
	data-slot="inbox-tabs"
	class="mb-1 flex shrink-0 gap-1 rounded-full bg-secondary p-1"
>
	{#each [false, true] as albums (albums)}
		<button
			type="button"
			aria-pressed={albumFeed.shown === albums}
			onclick={() => (albumFeed.shown = albums)}
			class="flex min-h-10 flex-1 items-center justify-center gap-2 rounded-full text-sm font-medium text-muted-foreground aria-pressed:bg-background aria-pressed:text-foreground"
		>
			{#if !albums}
				{t("added.albumFeed.chats")}
			{:else}
				{t("added.albumFeed.albums")}
				{#if albumFeed.newCount > 0}
					<span
						class="rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground"
					>
						{t("added.albumFeed.new", {
							number: formatInteger(albumFeed.newCount),
						})}
					</span>
				{/if}
			{/if}
		</button>
	{/each}
</div>
