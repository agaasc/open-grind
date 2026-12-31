<script lang="ts">
	import { goto } from "$app/navigation";
	import PencilSimpleIcon from "phosphor-svelte/lib/PencilSimpleIcon";
	import PlayIcon from "phosphor-svelte/lib/PlayIcon";
	import PlusIcon from "phosphor-svelte/lib/PlusIcon";
	import { toast } from "svelte-sonner";

	import { Button } from "#lib/components/ui/button/index.ts";
	import { formatInteger } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import {
		hiddenWith,
		picturesWith,
		pictureUrl,
	} from "#lib/mymeets/album.svelte.ts";
	import { isMyMeets } from "#lib/mymeets/here.ts";
	import type { Person } from "#lib/private-history/model.ts";
	import { firstFrameSrc } from "#lib/util/media.ts";
	import { openLightbox } from "#lib/util/photoswipe/index.ts";
	import { describeVaultError } from "#lib/vault/describe.ts";
	import { lookClass, photoLook } from "#lib/vault/look.svelte.ts";
	import { vault } from "#lib/vault/vault.svelte.ts";
	import ShowPhotos from "#lib/components/vault/ShowPhotos.svelte";
	import AddPictures from "./AddPictures.svelte";

	let { person }: { person: Person } = $props();

	let adding = $state(false);
	let choosing = $state(false);
	let shown = $state<number | null>(null);

	const personId = $derived(person.id);
	const media = $derived(picturesWith(person.id));
	/** Shown with him as well, but the vault is locked. */
	const hidden = $derived(hiddenWith(person.id));

	const unlock = () =>
		vault.unlock().catch((error: unknown) => {
			console.error(error);
			toast.error(describeVaultError(error));
		});

	// Closes with this page, so nothing stays open once it is hidden.
	$effect(() => {
		if (shown === null) return;
		if (!photoLook.clear) {
			shown = null;
			return;
		}
		const items = media;
		const controller = new AbortController();
		openLightbox({
			items: items.map((item) => ({
				src: pictureUrl(item),
				...(item.width && item.height
					? { width: item.width, height: item.height }
					: {}),
			})),
			index: shown,
			videoAt: (index) => {
				const item = items[index];
				return item?.type === "video"
					? { src: pictureUrl(item), poster: null }
					: null;
			},
			signal: controller.signal,
			onClosed: () => (shown = null),
		}).catch((error: unknown) => {
			if (controller.signal.aborted) return;
			console.error(error);
			toast.error(t("added.private.errors.failed"));
			shown = null;
		});
		return () => controller.abort();
	});
</script>

<section class="flex flex-col gap-3" data-slot="private-album">
	<div class="flex items-center justify-between gap-2">
		<h3 class="font-semibold">
			{t(
				isMyMeets
					? "added.mymeets.photo.photos"
					: "added.private.album.title",
			)}
			{#if media.length > 0}
				<span class="font-normal text-muted-foreground">
					{formatInteger(media.length)}
				</span>
			{/if}
		</h3>
		{#if media.length > 0 && isMyMeets}
			<ShowPhotos />
		{:else if media.length > 0}
			<Button
				variant="ghost"
				aria-pressed={choosing}
				onclick={() => (choosing = !choosing)}
			>
				{choosing
					? t("added.private.with.done")
					: t("added.places.edit")}
			</Button>
		{/if}
	</div>
	{#if media.length > 0 && !isMyMeets}
		<ShowPhotos class="justify-between" />
	{/if}
	<ul class="grid grid-cols-3 gap-1.5 @xl:grid-cols-5">
		{#each media as item, index (item.id)}
			<li class="aspect-square">
				<button
					type="button"
					class="relative size-full overflow-hidden rounded-xl bg-muted"
					aria-label={choosing
						? t("added.private.album.deleteItem", {
								number: formatInteger(index + 1),
							})
						: t("added.private.album.openItem", {
								number: formatInteger(index + 1),
							})}
					onclick={() => {
						photoLook.whenClear(() => {
							if (choosing || isMyMeets)
								void goto(`/settings/picture/${item.id}`);
							else shown = index;
						});
					}}
				>
					{#if item.type === "photo"}
						<img
							src={pictureUrl(item, true)}
							alt=""
							loading="lazy"
							draggable="false"
							class={["size-full object-cover", lookClass()]}
						/>
					{:else}
						<!-- svelte-ignore a11y_media_has_caption -->
						<video
							src={firstFrameSrc(pictureUrl(item))}
							preload="metadata"
							muted
							playsinline
							class={[
								"pointer-events-none size-full object-cover",
								lookClass(),
							]}
						></video>
						<PlayIcon
							weight="fill"
							class="absolute inset-0 m-auto size-8 drop-shadow-lg"
						/>
					{/if}
					{#if choosing}
						<span
							class="absolute end-1.5 top-1.5 rounded-full bg-primary p-1.5 text-primary-foreground"
						>
							<PencilSimpleIcon weight="bold" class="size-4" />
						</span>
					{/if}
				</button>
			</li>
		{/each}
		<li class="aspect-square">
			<Button
				variant="secondary"
				class="size-full flex-col rounded-xl"
				onclick={() => (adding = true)}
			>
				<PlusIcon weight="bold" class="size-6" />
				{t("added.private.album.add")}
			</Button>
		</li>
	</ul>
	{#if hidden > 0}
		<Button variant="secondary" size="lg" onclick={() => void unlock()}>
			{t("added.mymeets.photo.inVault", { count: hidden })}
		</Button>
	{/if}
	{#if !isMyMeets}
		<p class="text-sm text-muted-foreground">
			{t("added.private.album.note")}
		</p>
	{/if}
</section>

<AddPictures {personId} bind:open={adding} />
