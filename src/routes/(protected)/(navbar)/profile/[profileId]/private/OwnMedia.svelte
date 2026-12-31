<script lang="ts">
	import LockKeyIcon from "phosphor-svelte/lib/LockKeyIcon";
	import PlayIcon from "phosphor-svelte/lib/PlayIcon";
	import VaultIcon from "phosphor-svelte/lib/VaultIcon";
	import { toast } from "svelte-sonner";

	import { Button } from "#lib/components/ui/button/index.ts";
	import ShowPhotos from "#lib/components/vault/ShowPhotos.svelte";
	import { formatInteger } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import { privateMediaUrl } from "#lib/private-history/media.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import { firstFrameSrc } from "#lib/util/media.ts";
	import { openLightbox } from "#lib/util/photoswipe/index.ts";
	import { describeVaultError } from "#lib/vault/describe.ts";
	import { vaultKnown } from "#lib/vault/known.svelte.ts";
	import { vaultMediaUrl } from "#lib/vault/store.ts";
	import { lookClass, photoLook } from "#lib/vault/look.svelte.ts";
	import { vault } from "#lib/vault/vault.svelte.ts";

	/** What he keeps of someone, only while the journal is open. */
	let { profileId }: { profileId: number } = $props();

	const items = $derived([
		...(privateHistory.person(profileId)?.media ?? []).map((item) => ({
			...item,
			from: "journal" as const,
			src: privateMediaUrl({ id: item.id }),
			small: privateMediaUrl({ id: item.id, small: true }),
		})),
		// Empty while the vault is locked.
		...vault.items
			.filter(({ group }) => group.profileId === profileId)
			.map((item) => ({
				...item,
				from: "vault" as const,
				src: vaultMediaUrl({ id: item.id }),
				small: vaultMediaUrl({ id: item.id, small: true }),
			})),
	]);
	const locked = $derived(vault.open ? 0 : vaultKnown.countFrom(profileId));

	let shown = $state<number | null>(null);

	$effect(() => void vaultKnown.load());

	async function unlock() {
		try {
			await vault.unlock();
		} catch (error) {
			console.error(error);
			toast.error(describeVaultError(error));
		}
	}

	// Closes with this page, so nothing stays open once it is hidden.
	$effect(() => {
		if (shown === null) return;
		if (!photoLook.clear) {
			shown = null;
			return;
		}
		const held = items;
		const controller = new AbortController();
		openLightbox({
			items: held.map(({ src, width, height }) => ({
				src,
				...(width && height ? { width, height } : {}),
			})),
			index: shown,
			videoAt: (index) => {
				const item = held[index];
				return item?.type === "video"
					? { src: item.src, poster: null }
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

{#if items.length > 0 || locked > 0}
	<section
		class="mt-4 flex flex-col gap-2"
		data-slot="own-media"
		aria-label={t("added.private.ownMedia.title")}
	>
		<h2 class="flex items-center gap-2 text-sm font-semibold">
			<LockKeyIcon weight="bold" class="size-4 text-primary" />
			{t("added.private.ownMedia.title")}
			{#if items.length > 0}
				<span class="font-normal text-muted-foreground">
					{formatInteger(items.length)}
				</span>
			{/if}
		</h2>
		{#if items.length > 0}
			<ShowPhotos class="justify-between" />
			<ul
				data-scroll-intent="x"
				class="scrollbar-thin -mx-4 flex gap-2 overflow-x-auto px-4 pb-1"
			>
				{#each items as item, index (item.id)}
					<li class="shrink-0">
						<button
							type="button"
							class="relative h-30 w-24 overflow-hidden rounded-2xl bg-muted"
							aria-label={t(
								item.type === "video"
									? "added.private.ownMedia.a11y.video"
									: "added.private.ownMedia.a11y.photo",
								{ number: formatInteger(index + 1) },
							)}
							onclick={() =>
								photoLook.whenClear(() => (shown = index))}
						>
							{#if item.type === "photo"}
								<img
									src={item.small}
									alt=""
									loading="lazy"
									draggable="false"
									class={[
										"size-full object-cover",
										lookClass(),
									]}
								/>
							{:else}
								<!-- svelte-ignore a11y_media_has_caption -->
								<video
									src={firstFrameSrc(item.src)}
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
									class="absolute inset-0 m-auto size-7 text-white drop-shadow-lg"
								/>
							{/if}
							<span
								class="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/80 to-transparent px-2 pt-4 pb-1.5 text-start text-xs font-medium text-white"
							>
								{t(`added.private.ownMedia.from.${item.from}`)}
							</span>
						</button>
					</li>
				{/each}
			</ul>
		{/if}
		{#if locked > 0}
			<Button
				variant="secondary"
				class="self-start"
				disabled={vault.opening}
				onclick={unlock}
			>
				<VaultIcon weight="bold" />
				{t("added.private.ownMedia.unlock", { count: locked })}
			</Button>
		{/if}
	</section>
{/if}
