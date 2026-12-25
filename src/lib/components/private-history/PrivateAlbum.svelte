<script lang="ts">
	import PlayIcon from "phosphor-svelte/lib/PlayIcon";
	import PlusIcon from "phosphor-svelte/lib/PlusIcon";
	import TrashIcon from "phosphor-svelte/lib/TrashIcon";
	import { toast } from "svelte-sonner";

	import * as AlertDialog from "#lib/components/ui/alert-dialog/index.ts";
	import { Button } from "#lib/components/ui/button/index.ts";
	import Spinner from "#lib/components/ui/spinner/spinner.svelte";
	import { formatInteger } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import { pickMultipleMedia } from "#lib/platform/media-picker.ts";
	import { describePrivateError } from "#lib/private-history/describe.ts";
	import { privateMediaUrl } from "#lib/private-history/media.ts";
	import type { Person, PersonMedia } from "#lib/private-history/model.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import { openLightbox } from "#lib/util/photoswipe/index.ts";

	let { person }: { person: Person } = $props();

	let adding = $state(false);
	let choosing = $state(false);
	let deleting = $state.raw<PersonMedia | null>(null);
	let shown = $state<number | null>(null);

	const media = $derived(person.media);

	async function add() {
		if (adding) return;
		adding = true;
		try {
			const picked = await pickMultipleMedia("media");
			// One by one, so that a broken one does not cost the others.
			for (const one of picked) {
				try {
					await privateHistory.addMedia({
						personId: person.id,
						media: one,
					});
				} catch (error) {
					console.error(error);
					toast.error(describePrivateError(error));
				}
			}
		} catch (error) {
			console.error(error);
			toast.error(describePrivateError(error));
		} finally {
			adding = false;
		}
	}

	async function remove() {
		const gone = deleting;
		deleting = null;
		if (gone === null) return;
		try {
			await privateHistory.removeMedia({
				personId: person.id,
				mediaId: gone.id,
			});
		} catch (error) {
			console.error(error);
			toast.error(describePrivateError(error));
		}
	}

	// Closes with this page, so nothing stays open once it is hidden.
	$effect(() => {
		if (shown === null) return;
		const items = media;
		const controller = new AbortController();
		openLightbox({
			items: items.map(({ id, width, height }) => ({
				src: privateMediaUrl({ id }),
				...(width && height ? { width, height } : {}),
			})),
			index: shown,
			videoAt: (index) => {
				const item = items[index];
				return item?.type === "video"
					? { src: privateMediaUrl({ id: item.id }), poster: null }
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
			{t("added.private.album.title")}
			{#if media.length > 0}
				<span class="font-normal text-muted-foreground">
					{formatInteger(media.length)}
				</span>
			{/if}
		</h3>
		{#if media.length > 0}
			<Button
				variant="ghost"
				aria-pressed={choosing}
				onclick={() => (choosing = !choosing)}
			>
				{choosing
					? t("added.private.with.done")
					: t("common.actions.delete")}
			</Button>
		{/if}
	</div>
	<ul class="grid grid-cols-3 gap-1.5">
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
						if (choosing) deleting = item;
						else shown = index;
					}}
				>
					{#if item.type === "photo"}
						<img
							src={privateMediaUrl({ id: item.id, small: true })}
							alt=""
							loading="lazy"
							draggable="false"
							class="size-full object-cover"
						/>
					{:else}
						<!-- svelte-ignore a11y_media_has_caption -->
						<video
							src={`${privateMediaUrl({ id: item.id })}#t=0.001`}
							preload="metadata"
							muted
							playsinline
							class="pointer-events-none size-full object-cover"
						></video>
						<PlayIcon
							weight="fill"
							class="absolute inset-0 m-auto size-8 drop-shadow-lg"
						/>
					{/if}
					{#if choosing}
						<span
							class="absolute end-1.5 top-1.5 rounded-full bg-destructive p-1.5 text-white"
						>
							<TrashIcon weight="bold" class="size-4" />
						</span>
					{/if}
				</button>
			</li>
		{/each}
		<li class="aspect-square">
			<Button
				variant="secondary"
				class="size-full flex-col rounded-xl"
				disabled={adding}
				onclick={add}
			>
				{#if adding}
					<Spinner />
				{:else}
					<PlusIcon weight="bold" class="size-6" />
				{/if}
				{t("added.private.album.add")}
			</Button>
		</li>
	</ul>
	<p class="text-sm text-muted-foreground">
		{t("added.private.album.note")}
	</p>
</section>

<AlertDialog.Root
	bind:open={() => deleting !== null, (open) => !open && (deleting = null)}
>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>
				{t("added.private.album.deleteDialog.title")}
			</AlertDialog.Title>
			<AlertDialog.Description>
				{t("added.private.album.deleteDialog.description")}
			</AlertDialog.Description>
		</AlertDialog.Header>
		<AlertDialog.Footer>
			<AlertDialog.Cancel>{t("common.actions.cancel")}</AlertDialog.Cancel
			>
			<AlertDialog.Action variant="destructive" onclick={remove}>
				{t("common.actions.delete")}
			</AlertDialog.Action>
		</AlertDialog.Footer>
	</AlertDialog.Content>
</AlertDialog.Root>
