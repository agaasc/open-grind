<script lang="ts">
	import { untrack } from "svelte";
	import ImagesIcon from "phosphor-svelte/lib/ImagesIcon";
	import VideoIcon from "phosphor-svelte/lib/VideoIcon";
	import type { Snippet } from "svelte";
	import type { Attachment } from "svelte/attachments";
	import type { ClassValue } from "svelte/elements";

	import { showErrorToast } from "#lib/api/error-toast.ts";
	import { matureContentCovered } from "#lib/components/mature-content/mature-content.ts";
	import MatureContentCover from "#lib/components/mature-content/MatureContentCover.svelte";
	import MediaImage from "#lib/components/shared/MediaImage.svelte";
	import { t } from "#lib/i18n/index.ts";
	import { proxyMediaUrl } from "#lib/util/media.ts";
	import { stableSignedUrl } from "#lib/util/signed-url.ts";
	import VaultIcon from "phosphor-svelte/lib/VaultIcon";
	import {
		canSave,
		inVault,
		type NoSaving,
		type Saving,
		updateInVault,
	} from "#lib/vault/saving.ts";
	import { now } from "#lib/util/clock.ts";
	import { hasNoPlaysLeft } from "./album";
	import {
		type AlbumSlide,
		loadAlbumSlides,
		openAlbumLightbox,
	} from "./album-lightbox";

	let {
		albumId,
		albumContentId,
		coverUrl,
		hasPhoto,
		hasVideo,
		ourAlbum = false,
		label,
		class: className,
		contentClass,
		attach = () => {},
		onexpired,
		onopened,
		onclosed,
		onreply,
		onreact,
		saving,
		sharedAt,
		children,
	}: {
		albumId: number;
		albumContentId?: number;
		coverUrl: string | null;
		hasPhoto: boolean;
		hasVideo: boolean;
		ourAlbum?: boolean;
		label?: string;
		class?: ClassValue;
		contentClass?: ClassValue;
		attach?: Attachment<HTMLElement>;
		onexpired?: () => Promise<void>;
		onopened?: () => void;
		onclosed?: () => void;
		onreact?: (slide: AlbumSlide) => void;
		saving?: Saving | NoSaving;
		/** When it was sent last, so that nothing older is shown. */
		sharedAt?: number;
		onreply?: (reply: { slide: AlbumSlide; text: string }) => void;
		children?: Snippet;
	} = $props();

	type PreviewState =
		| { status: "idle" }
		| { status: "loading" }
		| { status: "open"; slides: AlbumSlide[] };

	let preview = $state<PreviewState>({ status: "idle" });
	const kept = $derived(
		saving !== undefined && canSave(saving) && inVault(saving),
	);
	const covered = $derived(!ourAlbum && matureContentCovered());
	const accessibleLabel = $derived(
		label ?? t("media.album.preview.a11y.open"),
	);

	let loadedCoverUrl = $state<string | null>(null);
	const shownCoverUrl = $derived(
		stableSignedUrl({ latest: coverUrl, loaded: loadedCoverUrl }),
	);

	function bringUpToDate(slides: AlbumSlide[]) {
		if (!kept || saving === undefined || !canSave(saving)) return;
		void updateInVault({
			saving,
			origins: slides
				.filter((slide) => !hasNoPlaysLeft(slide))
				.map(({ contentId }) => String(contentId)),
		});
	}

	function open(event: MouseEvent & { currentTarget: HTMLElement }) {
		if (preview.status !== "idle") return;
		if (!event.currentTarget.matches(":focus-visible"))
			event.currentTarget.blur();
		preview = { status: "loading" };
	}

	$effect(() => {
		if (preview.status !== "loading") return;
		const controller = new AbortController();
		// One in the vault is asked for anew, or what is new would be missed.
		const since = untrack(() => (kept ? now() : sharedAt));
		const loading =
			since === undefined
				? loadAlbumSlides(albumId)
				: loadAlbumSlides(albumId, since);
		loading
			.then((slides) => {
				if (controller.signal.aborted) return;
				preview =
					slides.length === 0
						? { status: "idle" }
						: { status: "open", slides };
				if (slides.length > 0) untrack(() => onopened?.());
				untrack(() => bringUpToDate(slides));
			})
			.catch((error: unknown) => {
				if (controller.signal.aborted) return;
				console.error(error);
				showErrorToast({
					label: t("media.album.preview.errors.loadFailed"),
					error,
				});
				preview = { status: "idle" };
			});
		return () => controller.abort();
	});

	$effect(() => {
		if (preview.status !== "open") return;
		const { slides } = preview;
		const controller = new AbortController();
		openAlbumLightbox({
			albumId,
			albumContentId,
			slides,
			onreply,
			onreact,
			// It changes with every message, which must not close the album.
			saving: untrack(() => saving === undefined)
				? undefined
				: () => saving ?? "UNKNOWN",
			signal: controller.signal,
			onClosed: () => {
				preview = { status: "idle" };
				onclosed?.();
			},
		}).catch((error: unknown) => {
			if (controller.signal.aborted) return;
			console.error(error);
			showErrorToast({
				label: t("media.album.preview.errors.openFailed"),
				error,
			});
			preview = { status: "idle" };
		});
		return () => controller.abort();
	});
</script>

{#snippet content()}
	{#if kept}
		<span
			class="absolute end-2 top-2 z-1 rounded-full bg-card p-1.5"
			data-slot="in-vault"
		>
			<VaultIcon weight="fill" class="size-4 text-primary" />
			<span class="sr-only">{t("added.vault.save.kept")}</span>
		</span>
	{/if}
	<MediaImage
		src={proxyMediaUrl(shownCoverUrl)}
		onload={() => (loadedCoverUrl = shownCoverUrl)}
		{onexpired}
		class="absolute top-0 left-0 h-full w-full rounded-[inherit]"
		imgClass="bg-card-foreground/10"
	/>
	<div class={["@container absolute top-0 left-0 size-full", contentClass]}>
		<div
			class="absolute bottom-1/5 left-1/2 flex -translate-x-1/2 items-center gap-1 px-2 py-0.5 *:aspect-square *:w-[24cqw] *:rounded-full *:bg-card *:p-[6cqw]"
		>
			{#if hasPhoto}
				<div data-slot="album-preview-photo-badge">
					<ImagesIcon
						width="100%"
						height="auto"
						weight="fill"
						color="var(--color-neutral-200)"
					/>
				</div>
			{/if}
			{#if hasVideo}
				<div data-slot="album-preview-video-badge">
					<VideoIcon
						width="100%"
						height="auto"
						weight="fill"
						color="var(--color-neutral-200)"
					/>
				</div>
			{/if}
		</div>
	</div>
{/snippet}

{#if covered}
	<div
		data-slot="album-preview"
		role="group"
		aria-label={accessibleLabel}
		class={["relative", className, contentClass]}
		{@attach attach}
	>
		{@render content()}
		<MatureContentCover class="rounded-[inherit]" />
		{@render children?.()}
	</div>
{:else}
	<button
		data-slot="album-preview"
		class={[
			"focus-ring-overlay relative",
			className,
			contentClass,
			{
				"cursor-pointer": preview.status === "idle",
				"opacity-50": preview.status === "loading",
			},
		]}
		aria-label={accessibleLabel}
		onclick={open}
		aria-disabled={preview.status !== "idle"}
		{@attach attach}
	>
		{@render content()}
		{@render children?.()}
	</button>
{/if}

<style>
	:global(.pswp__img) {
		object-fit: contain;
	}
</style>
