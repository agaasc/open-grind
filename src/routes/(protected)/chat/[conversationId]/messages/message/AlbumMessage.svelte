<script lang="ts">
	import { extra } from "#lib/extras/extras.svelte.ts";
	import AlbumPreview from "#lib/components/album/AlbumPreview.svelte";
	import { t } from "#lib/i18n/index.ts";
	import type { AlbumMessage } from "#lib/model/messaging/messages.ts";
	import { AlbumMessageState } from "./album-message.svelte";
	import LockedMedia from "./LockedMedia.svelte";
	import { mediaRenewal } from "./media-renewal";
	import { MessageMediaState } from "./message-media.svelte";
	import { singleClick } from "./single-click";

	let { message }: { message: AlbumMessage["body"] } = $props();

	const media = new MessageMediaState();
	const renewMedia = mediaRenewal();
	const album = new AlbumMessageState({ message: () => message });

	const className: import("svelte/elements").ClassValue = $derived([
		"aspect-3/4 h-auto",
		media.widthClass,
		{
			"ring ring-accent": message.hasUnseenContent,
			"size-full": media.clone,
		},
	]);

	const contentClass: import("svelte/elements").ClassValue = $derived([
		"rounded-xl",
		media.cornerClass,
	]);
</script>

{#if album.isViewable}
	<AlbumPreview
		albumId={message.albumId}
		coverUrl={message.coverUrl}
		hasPhoto={message.hasPhoto}
		hasVideo={message.hasVideo}
		ourAlbum={album.isOurAlbum}
		class={className}
		{contentClass}
		attach={(element) => {
			const stopMedia = media.attach(element);
			const stopClick = singleClick(element);
			return () => {
				stopMedia?.();
				stopClick?.();
			};
		}}
		onexpired={renewMedia}
		onreply={album.canReply ? album.reply : undefined}
		onreact={album.canReply ? album.react : undefined}
		saving={extra("vault") ? album.saving : undefined}
		sharedAt={album.sharedAt}
	>
		{@render media.adornments?.()}
	</AlbumPreview>
{:else}
	<div
		data-slot="locked-album"
		class={[className, contentClass, "relative"]}
		{@attach media.attach}
	>
		<LockedMedia class={media.cornerClass} />
		{#if album.isOurAlbum && extra("stopSharing")}
			<span
				class="absolute inset-x-2 bottom-3 text-center text-sm text-balance text-muted-foreground"
			>
				{t("added.albumAccess.notShared")}
			</span>
		{:else if album.hasLeft}
			<span
				class="absolute inset-x-2 bottom-3 text-center text-sm text-balance text-muted-foreground"
			>
				{t("added.albumAccess.given")}
			</span>
		{/if}
		{@render media.adornments?.()}
	</div>
{/if}
