<script lang="ts">
	import ImageSquareIcon from "phosphor-svelte/lib/ImageSquareIcon";
	import ImagesIcon from "phosphor-svelte/lib/ImagesIcon";
	import VaultIcon from "phosphor-svelte/lib/VaultIcon";

	import { Button } from "#lib/components/ui/button/index.ts";
	import { t } from "#lib/i18n/index.ts";
	import {
		inVault,
		save,
		type SaveWay,
		type Saving,
		vaultLink,
	} from "#lib/vault/saving.ts";

	let {
		panel,
		saving,
		origin,
	}: {
		panel: { open: boolean };
		saving: () => Saving | null;
		/** The one that is shown now, asked for when a button is tapped. */
		origin: () => string | undefined;
	} = $props();

	function choose(way: SaveWay, only?: string) {
		const what = saving();
		panel.open = false;
		if (what !== null) void save({ saving: what, way, only });
	}
</script>

{#if panel.open}
	{@const what = saving()}
	<!-- In place, because a dialog would lie under the open photo. -->
	<div
		role="group"
		aria-label={t("added.vault.save.button")}
		data-slot="save-panel"
		class="pointer-events-auto absolute inset-x-3 bottom-[calc(var(--safe-area-bottom)+--spacing(3))] mx-auto flex max-w-md flex-col gap-2 rounded-3xl border bg-background p-4"
	>
		<Button size="lg" onclick={() => choose("photos", origin())}>
			<ImageSquareIcon class="size-5" />
			{t("added.vault.toPhotos")}
		</Button>
		{#if what && inVault(what, origin())}
			<Button size="lg" variant="secondary" href={vaultLink(what)}>
				<VaultIcon weight="fill" class="size-5" />
				{t("added.vault.save.view")}
			</Button>
		{:else}
			<Button
				size="lg"
				variant="secondary"
				onclick={() => choose("vault", origin())}
			>
				<VaultIcon class="size-5" />
				{t("added.vault.save.action")}
			</Button>
		{/if}
		{#if saving()?.album}
			<div class="grid grid-cols-2 gap-2">
				<Button
					variant="secondary"
					class="h-auto min-h-11 whitespace-normal"
					onclick={() => choose("photos")}
				>
					<ImagesIcon class="size-5" />
					{t("added.vault.save.albumToPhotos")}
				</Button>
				<Button
					variant="secondary"
					class="h-auto min-h-11 whitespace-normal"
					onclick={() => choose("vault")}
				>
					<VaultIcon class="size-5" />
					{t("added.vault.save.albumToVault")}
				</Button>
			</div>
		{/if}
		<p class="px-2 text-center text-sm text-muted-foreground">
			{t("added.vault.save.photosNote")}
		</p>
		<Button variant="ghost" onclick={() => (panel.open = false)}>
			{t("common.actions.cancel")}
		</Button>
	</div>
{/if}
