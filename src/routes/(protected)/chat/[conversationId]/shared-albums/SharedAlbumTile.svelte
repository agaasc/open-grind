<script lang="ts">
	import AlbumPreview from "#lib/components/album/AlbumPreview.svelte";
	import { t } from "#lib/i18n/index.ts";
	import type { SharedAlbum } from "#lib/model/messaging/albums.ts";
	import { AlbumMessageState } from "../messages/message/album-message.svelte";

	let {
		album,
		profileId,
		number,
		onexpired,
	}: {
		album: SharedAlbum;
		profileId: number;
		number: number;
		onexpired: () => Promise<void>;
	} = $props();

	const coverUrl = $derived(album.content?.coverUrl ?? null);
	const hasPhoto = $derived((album.contentCount?.imageCount ?? 0) > 0);
	const hasVideo = $derived((album.contentCount?.videoCount ?? 0) > 0);
	const opened = new AlbumMessageState({
		message: () => ({
			...{ albumId: album.albumId, ownerProfileId: profileId },
			...{ expiresAt: album.expiresAt, coverUrl, hasPhoto, hasVideo },
			hasUnseenContent: album.hasUnseenContent,
			isViewable: album.albumViewable,
		}),
	});
</script>

<AlbumPreview
	albumId={album.albumId}
	{coverUrl}
	{hasPhoto}
	{hasVideo}
	label={t("added.sharedAlbums.album", { number: String(number) })}
	class={[
		"aspect-3/4 h-auto w-full",
		album.hasUnseenContent && "ring ring-accent",
	]}
	contentClass="rounded-xl"
	{onexpired}
	onreply={opened.reply}
	onreact={opened.react}
	saving={opened.saving}
/>
