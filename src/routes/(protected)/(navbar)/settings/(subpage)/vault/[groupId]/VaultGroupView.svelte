<script lang="ts">
	import { SvelteSet } from "svelte/reactivity";
	import { toast } from "svelte-sonner";

	import { Button } from "#lib/components/ui/button/index.ts";
	import VaultActions from "#lib/components/vault/VaultActions.svelte";
	import VaultTile from "#lib/components/vault/VaultTile.svelte";
	import { formatDate, formatInteger } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import { openLightbox } from "#lib/util/photoswipe/index.ts";
	import { applyVaultActions } from "#lib/vault/lightbox-actions.ts";
	import { describeVaultError, vaultGroupName } from "#lib/vault/describe.ts";
	import { vaultMediaUrl } from "#lib/vault/store.ts";
	import { vault } from "#lib/vault/vault.svelte.ts";

	let { groupId }: { groupId: string } = $props();

	const group = $derived(vault.groups.find(({ id }) => id === groupId));
	const items = $derived(group?.items ?? []);
	const chosen = new SvelteSet<string>();
	let selecting = $state(false);
	let shown = $state<number | null>(null);

	function stopSelecting() {
		selecting = false;
		chosen.clear();
	}

	// Closes with this page, so nothing stays open once the vault is locked.
	$effect(() => {
		if (shown === null) return;
		const held = items;
		const controller = new AbortController();
		openLightbox({
			items: held.map(({ id, width, height }) => ({
				src: vaultMediaUrl({ id }),
				...(width && height ? { width, height } : {}),
			})),
			index: shown,
			videoAt: (index) => {
				const item = held[index];
				return item?.type === "video"
					? { src: vaultMediaUrl({ id: item.id }), poster: null }
					: null;
			},
			configure: (lightbox) =>
				applyVaultActions(lightbox, {
					idAt: (index) => held[index]?.id ?? null,
				}),
			signal: controller.signal,
			onClosed: () => (shown = null),
		}).catch((error: unknown) => {
			if (controller.signal.aborted) return;
			console.error(error);
			toast.error(describeVaultError(error));
			shown = null;
		});
		return () => controller.abort();
	});
</script>

{#if group === undefined}
	<p class="py-10 text-center">{t("added.vault.empty")}</p>
{:else}
	<div class="flex items-center justify-between gap-3">
		<div class="flex min-w-0 flex-col">
			<h2 class="truncate text-lg font-semibold">
				{vaultGroupName(group)}
			</h2>
			<span class="text-sm text-muted-foreground">
				{selecting
					? t("added.vault.selected", {
							number: formatInteger(chosen.size),
						})
					: t("added.vault.savedOn", {
							date: formatDate({
								date: group.savedAt,
								preset: "dayMonthYear",
							}),
						})}
			</span>
		</div>
		<div class="flex shrink-0">
			{#if selecting}
				<Button
					variant="ghost"
					onclick={() => items.forEach(({ id }) => chosen.add(id))}
				>
					{t("added.vault.selectAll")}
				</Button>
			{/if}
			<Button
				variant="ghost"
				onclick={() =>
					selecting ? stopSelecting() : (selecting = true)}
			>
				{t(selecting ? "added.vault.done" : "added.vault.select")}
			</Button>
		</div>
	</div>
	<ul class="grid grid-cols-3 gap-2">
		{#each items as item, index (item.id)}
			<li>
				<VaultTile
					src={vaultMediaUrl({
						id: item.id,
						small: item.type === "photo",
					})}
					video={item.type === "video"}
					label={t(
						item.type === "video"
							? "added.vault.video"
							: "added.vault.photo",
						{ number: formatInteger(index + 1) },
					)}
					selected={selecting ? chosen.has(item.id) : undefined}
					onclick={() => {
						if (!selecting) shown = index;
						else if (!chosen.delete(item.id)) chosen.add(item.id);
					}}
				/>
			</li>
		{/each}
	</ul>
	{#if selecting && chosen.size > 0}
		<VaultActions
			ids={() => [...chosen]}
			ondone={stopSelecting}
			class="sticky bottom-nav-clear rounded-2xl border bg-background p-1"
		/>
	{/if}
{/if}
