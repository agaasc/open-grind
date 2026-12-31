<script lang="ts">
	import { resolve } from "$app/paths";

	import UserAvatar from "#lib/components/profile/UserAvatar.svelte";
	import { nameFor } from "#lib/details/details.svelte.ts";
	import { t } from "#lib/i18n/index.ts";
	import type { FeedAlbum } from "#lib/model/messaging/albums.ts";
	import type { LinkedProfile } from "#lib/private-history/linked-profile.ts";
	import { proxyMediaUrl } from "#lib/util/media.ts";
	import type { SelectionSet } from "#lib/util/selection.svelte.ts";
	import AlbumFeedTile from "./AlbumFeedTile.svelte";

	let {
		albums,
		known,
		photo = null,
		selection = null,
	}: {
		/** All from the same person. */
		albums: FeedAlbum[];
		/** What this device knows of him, for a picture Grindr did not send. */
		known: LinkedProfile;
		/** The one in the list of chats, which is of today. */
		photo?: string | null;
		/** Null while nothing is being selected. */
		selection?: SelectionSet<number> | null;
	} = $props();

	const profileId = $derived(albums[0]!.ownerProfileId);
	const profile = $derived(albums[0]!.profile);
	const name = $derived(
		nameFor(profileId, profile?.name ?? known.name) ??
			t("added.private.with.unnamed"),
	);
	const online = $derived((profile?.onlineUntil ?? 0) > Date.now());
</script>

{#snippet person()}
	<span class="relative shrink-0">
		<UserAvatar
			{profileId}
			mediaHash={photo ?? known.photo}
			saved={profile?.profileUrl
				? proxyMediaUrl(profile.profileUrl)
				: photo
					? null
					: known.face}
			class="size-12 overflow-hidden rounded-full"
		/>
		{#if online}
			<span
				class="absolute end-0 bottom-0 size-3.5 rounded-full border-2 border-background bg-green-500"
				aria-hidden="true"
			></span>
		{/if}
	</span>
	<span class="min-w-0 flex-1 truncate font-medium" translate="no"
		>{name}</span
	>
	<span class="shrink-0 text-sm text-muted-foreground">
		{t("added.albumFeed.count", { count: albums.length })}
	</span>
{/snippet}

<section
	class="flex flex-col gap-2.5"
	data-slot="album-feed-person"
	aria-label={name}
>
	{#if selection === null}
		<a
			href={resolve("/(protected)/(navbar)/profile/[profileId]", {
				profileId: String(profileId),
			})}
			aria-label={t("added.albumFeed.profile", { name })}
			class="flex min-h-12 items-center gap-3 rounded-full pe-1"
		>
			{@render person()}
		</a>
	{:else}
		<div class="flex min-h-12 items-center gap-3 pe-1">
			{@render person()}
		</div>
	{/if}
	<ul class="grid grid-cols-3 gap-2">
		{#each albums as album (album.albumId)}
			<li class="min-w-0">
				<AlbumFeedTile
					{album}
					{name}
					selected={selection?.has(album.albumId) ?? null}
					onselect={() => selection?.toggle(album.albumId)}
				/>
			</li>
		{/each}
	</ul>
</section>
