<script lang="ts">
	import {
		pictureById,
		picturesWith,
		pictureUrl,
	} from "#lib/mymeets/album.svelte.ts";
	import { t } from "#lib/i18n/index.ts";
	import { firstFrameSrc } from "#lib/util/media.ts";
	import { goBack } from "#lib/util/history.ts";
	import { openLightbox } from "#lib/util/photoswipe/index.ts";
	import { lookClass, photoLook } from "#lib/vault/look.svelte.ts";
	import ShownWith from "./ShownWith.svelte";

	/** One photo or video, and all the places it shows in. */
	let { pictureId }: { pictureId: string } = $props();

	const picture = $derived(pictureById(pictureId));
	let zoomed = $state(false);

	const back = () => goBack({ fallback: "/chat" });

	// Closes with this page, so nothing stays open once it is locked.
	$effect(() => {
		if (!zoomed || picture === null) return;
		if (!photoLook.clear) {
			zoomed = false;
			return;
		}
		const [first] = picture.with;
		const near =
			first === undefined
				? [picture]
				: picturesWith(first).filter(({ type }) => type === "photo");
		const controller = new AbortController();
		openLightbox({
			items: near.map((one) => ({
				src: pictureUrl(one),
				...(one.width && one.height
					? { width: one.width, height: one.height }
					: {}),
			})),
			index: Math.max(
				0,
				near.findIndex(({ id }) => id === pictureId),
			),
			videoAt: () => null,
			signal: controller.signal,
			onClosed: () => (zoomed = false),
		}).catch((error: unknown) => {
			if (!controller.signal.aborted) console.error(error);
			zoomed = false;
		});
		return () => controller.abort();
	});
</script>

{#if picture !== null}
	<div class="flex flex-col gap-3 @2xl:flex-row @2xl:gap-6">
		<div class="flex min-w-0 flex-col @2xl:flex-1">
			{#if picture.type === "photo"}
				<button
					type="button"
					class="overflow-hidden rounded-3xl bg-muted"
					aria-label={t("added.mymeets.photo.zoom")}
					onclick={() => photoLook.whenClear(() => (zoomed = true))}
				>
					<img
						src={pictureUrl(picture)}
						alt=""
						draggable="false"
						class={[
							"mx-auto max-h-[58dvh] @2xl:max-h-[78dvh] w-full object-contain",
							lookClass("large"),
						]}
					/>
				</button>
			{:else if !photoLook.clear}
				<button
					type="button"
					class="relative overflow-hidden rounded-3xl bg-muted"
					aria-label={t("added.vault.show")}
					onclick={() => void photoLook.show()}
				>
					<!-- svelte-ignore a11y_media_has_caption -->
					<video
						src={firstFrameSrc(pictureUrl(picture))}
						preload="metadata"
						muted
						playsinline
						class={[
							"pointer-events-none max-h-[58dvh] @2xl:max-h-[78dvh] w-full",
							lookClass("large"),
						]}
					></video>
				</button>
			{:else}
				<!-- svelte-ignore a11y_media_has_caption -->
				<video
					src={pictureUrl(picture)}
					controls
					playsinline
					class="max-h-[58dvh] @2xl:max-h-[78dvh] w-full rounded-3xl bg-muted"
				></video>
			{/if}
		</div>
		<div class="flex shrink-0 flex-col gap-3 @2xl:w-80">
			<ShownWith {picture} ondeleted={back} />
		</div>
	</div>
{/if}
