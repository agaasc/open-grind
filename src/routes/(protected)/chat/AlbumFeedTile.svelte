<script lang="ts">
	import CheckCircleIcon from "phosphor-svelte/lib/CheckCircleIcon";

	import { resolve } from "$app/paths";

	import { albumFeed } from "#lib/albums/album-feed.svelte.ts";
	import { sharedWithUs } from "#lib/chat/shared-with-us.svelte.ts";
	import AlbumPreview from "#lib/components/album/AlbumPreview.svelte";
	import { nameFor } from "#lib/details/details.svelte.ts";
	import { t } from "#lib/i18n/index.ts";
	import type { FeedAlbum } from "#lib/model/messaging/albums.ts";
	import { proxyMediaUrl } from "#lib/util/media.ts";
	import {
		type NoSaving,
		type Saving,
		savingReceivedAlbum,
	} from "#lib/vault/saving.ts";
	import LockedMedia from "./[conversationId]/messages/message/LockedMedia.svelte";

	let {
		album,
		selected = null,
		onselect,
	}: {
		album: FeedAlbum;
		/** Null while nothing is being selected. */
		selected?: boolean | null;
		onselect?: () => void;
	} = $props();

	const { albumId, ownerProfileId } = $derived(album);
	const name = $derived(
		nameFor(album.ownerProfileId, album.profile?.name) ??
			t("added.private.with.unnamed"),
	);
	const isNew = $derived(albumFeed.isNew(album));
	const online = $derived((album.profile?.onlineUntil ?? 0) > Date.now());
	/** Only his own word that there is no limit lets it be saved. */
	const saving = $derived.by((): Saving | NoSaving => {
		const limit = sharedWithUs.limitOf({
			...{ albumId, profileId: ownerProfileId },
		});
		return limit === "INDEFINITE"
			? savingReceivedAlbum({
					...{ albumId, ownerProfileId },
					person: album.profile?.name ?? null,
				})
			: (limit ?? "UNKNOWN");
	});

	function opened() {
		sharedWithUs
			.load(ownerProfileId)
			.catch((error: unknown) => console.warn(error));
	}
</script>

<div class="relative flex flex-col gap-1" data-slot="album-feed-tile">
	<div class="relative">
		{#if album.albumViewable}
			<AlbumPreview
				{albumId}
				coverUrl={album.coverContent?.location ?? null}
				hasPhoto={album.imageCount > 0}
				hasVideo={album.videoCount > 0}
				label={t("added.albumFeed.open", { name })}
				class={[
					"block aspect-3/4 h-auto w-full",
					isNew && "ring ring-accent",
				]}
				contentClass="rounded-xl"
				onexpired={() => albumFeed.load()}
				onopened={opened}
				onclosed={() => albumFeed.opened(album)}
				{saving}
			/>
			{#if isNew}
				<span
					class="pointer-events-none absolute start-2 top-2 size-2.5 rounded-full bg-primary"
				></span>
			{/if}
		{:else}
			<LockedMedia class="aspect-3/4 h-auto w-full" />
			<span
				class="absolute inset-x-2 bottom-3 text-center text-xs text-balance text-muted-foreground"
			>
				{t("added.albumFeed.locked")}
			</span>
		{/if}
	</div>
	<a
		href={resolve("/(protected)/(navbar)/profile/[profileId]", {
			profileId: String(ownerProfileId),
		})}
		aria-label={t("added.albumFeed.profile", { name })}
		class="flex min-h-9 items-center gap-1.5 px-0.5 text-sm font-medium"
	>
		{#if album.profile?.profileUrl}
			<img
				src={proxyMediaUrl(album.profile.profileUrl)}
				alt=""
				loading="lazy"
				class="size-6 shrink-0 rounded-full bg-muted object-cover"
			/>
		{/if}
		{#if online}
			<span
				class="size-2 shrink-0 rounded-full bg-green-500"
				aria-hidden="true"
			></span>
		{/if}
		<span class="truncate" translate="no">{name}</span>
	</a>
	{#if selected !== null}
		<button
			type="button"
			aria-pressed={selected}
			aria-label={t("added.albumFeed.selectOne", { name })}
			onclick={onselect}
			class={[
				"absolute inset-0 z-10 rounded-xl",
				selected && "bg-primary/20 ring-2 ring-primary",
			]}
		>
			<span class="absolute end-2 top-2">
				<CheckCircleIcon
					weight={selected ? "fill" : "regular"}
					class={[
						"size-7 rounded-full bg-black/50",
						selected ? "text-primary" : "text-white",
					]}
				/>
			</span>
		</button>
	{/if}
</div>
