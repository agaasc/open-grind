<script lang="ts">
	import XIcon from "phosphor-svelte/lib/XIcon";

	import { sharedWithUs } from "#lib/chat/shared-with-us.svelte.ts";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { t } from "#lib/i18n/index.ts";
	import { dismissOnBackGesture } from "#lib/platform/back-gesture-event.svelte.ts";
	import SharedAlbumTile from "./SharedAlbumTile.svelte";

	let {
		profileId,
		name,
		onclose,
	}: {
		profileId: number;
		name: string | null;
		onclose: () => void;
	} = $props();

	const albums = $derived(sharedWithUs.by(profileId));

	dismissOnBackGesture({ active: () => true, dismiss: () => onclose() });

	function onkeydown(event: KeyboardEvent) {
		// An open album closes first.
		if (event.key !== "Escape" || document.querySelector(".pswp")) return;
		event.stopPropagation();
		onclose();
	}
</script>

<svelte:window {onkeydown} />

<!-- Not a dialog, because an open album would lie under it. -->
<section
	data-slot="shared-albums"
	aria-label={t("added.sharedAlbums.title")}
	class="absolute inset-0 z-20 flex flex-col bg-background pt-(--safe-area-top) split:bg-card"
>
	<div
		class="flex h-(--chat-header-height) shrink-0 items-center gap-3 ps-5 pe-3"
	>
		<h2 class="min-w-0 flex-1 truncate py-3 text-lg font-semibold">
			{name
				? t("added.sharedAlbums.of", { name })
				: t("added.sharedAlbums.title")}
		</h2>
		<Button
			variant="ghost"
			size="icon-lg"
			class="size-12 rounded-full"
			aria-label={t("added.sharedAlbums.close")}
			onclick={onclose}
		>
			<XIcon class="size-6" />
		</Button>
	</div>
	{#if albums.length === 0}
		<p class="p-8 text-center text-muted-foreground">
			{t("added.sharedAlbums.none")}
		</p>
	{:else}
		<ul
			class="grid min-h-0 grid-cols-3 content-start gap-2 overflow-y-auto px-4 pt-1 pb-8"
		>
			{#each albums as album, index (album.albumId)}
				<li>
					<SharedAlbumTile
						{album}
						{profileId}
						number={index + 1}
						onexpired={() => sharedWithUs.load(profileId)}
					/>
				</li>
			{/each}
		</ul>
	{/if}
</section>
