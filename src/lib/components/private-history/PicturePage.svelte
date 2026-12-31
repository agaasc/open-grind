<script lang="ts">
	import {
		pictureById,
		picturesWith,
		pictureUrl,
	} from "#lib/mymeets/album.svelte.ts";
	import { t } from "#lib/i18n/index.ts";
	import { goBack } from "#lib/util/history.ts";
	import { openLightbox } from "#lib/util/photoswipe/index.ts";
	import ShownWith from "./ShownWith.svelte";

	/** One photo or video, and all the places it shows in. */
	let { pictureId }: { pictureId: string } = $props();

	const picture = $derived(pictureById(pictureId));
	let zoomed = $state(false);

	const back = () => goBack({ fallback: "/chat" });

	// Closes with this page, so nothing stays open once it is locked.
	$effect(() => {
		if (!zoomed || picture === null) return;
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
	{#if picture.type === "photo"}
		<button
			type="button"
			class="overflow-hidden rounded-3xl bg-muted"
			aria-label={t("added.mymeets.photo.zoom")}
			onclick={() => (zoomed = true)}
		>
			<img
				src={pictureUrl(picture)}
				alt=""
				draggable="false"
				class="mx-auto max-h-[58dvh] w-full object-contain"
			/>
		</button>
	{:else}
		<!-- svelte-ignore a11y_media_has_caption -->
		<video
			src={pictureUrl(picture)}
			controls
			playsinline
			class="max-h-[58dvh] w-full rounded-3xl bg-muted"
		></video>
	{/if}
	<ShownWith {picture} ondeleted={back} />
{/if}
