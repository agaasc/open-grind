<script lang="ts" module>
	import type { VaultGroup, VaultSource } from "#lib/vault/model.ts";

	export type Savable = {
		group: VaultGroup;
		/** The small picture that is shown for each. */
		items: (VaultSource & { thumb: string })[];
	};
</script>

<script lang="ts">
	import { toast } from "svelte-sonner";
	import { SvelteSet } from "svelte/reactivity";

	import { Button } from "#lib/components/ui/button/index.ts";
	import * as ResponsiveDialog from "#lib/components/ui/responsive-dialog/index.ts";
	import Spinner from "#lib/components/ui/spinner/spinner.svelte";
	import { formatInteger } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import {
		describeVaultError,
		reportKept,
		vaultGroupName,
	} from "#lib/vault/describe.ts";
	import { vault } from "#lib/vault/vault.svelte.ts";
	import VaultProgressBar from "./VaultProgressBar.svelte";
	import VaultTile from "./VaultTile.svelte";

	let {
		open = $bindable(),
		load,
	}: {
		open: boolean;
		/** With fresh links, each time this opens. */
		load: () => Promise<Savable>;
	} = $props();

	let savable = $state.raw<Savable | null>(null);
	let failure = $state.raw<unknown>(null);
	const chosen = new SvelteSet<string>();

	$effect(() => {
		if (!open) return;
		let left = false;
		savable = null;
		failure = null;
		chosen.clear();
		load()
			.then((loaded) => {
				if (!left) savable = loaded;
			})
			.catch((error: unknown) => {
				console.error(error);
				if (!left) failure = error;
			});
		return () => {
			left = true;
		};
	});

	const items = $derived(savable?.items ?? []);
	const saving = $derived(vault.progress !== null || vault.opening);

	function toggle(origin: string) {
		if (!chosen.delete(origin)) chosen.add(origin);
	}

	async function save(sources: Savable["items"]) {
		if (savable === null) return;
		try {
			reportKept(await vault.keep(savable.group, sources));
			chosen.clear();
		} catch (error) {
			console.error(error);
			toast.error(describeVaultError(error));
		}
	}
</script>

<ResponsiveDialog.Root bind:open>
	<ResponsiveDialog.Content
		class="flex flex-col"
		dialogClass="max-h-[calc(var(--screen-safe)-4rem)] sm:max-w-md"
		drawerClass="max-h-screen-safe"
		dialogProps={{ showCloseButton: true }}
		data-autofocus
	>
		<ResponsiveDialog.Header class="pb-2">
			<ResponsiveDialog.Title>
				{savable
					? vaultGroupName(savable.group)
					: t("added.vault.save.action")}
			</ResponsiveDialog.Title>
			<ResponsiveDialog.Description>
				{t("added.vault.save.note")}
			</ResponsiveDialog.Description>
		</ResponsiveDialog.Header>
		<ResponsiveDialog.Body
			data-slot="save-to-vault"
			class="flex flex-col gap-4 overflow-y-auto"
			dialogClass="-mx-1 px-1"
			drawerClass="px-4 pb-4"
		>
			{#if failure !== null}
				<p role="alert">{describeVaultError(failure)}</p>
			{:else if savable === null}
				<Spinner class="mx-auto my-8" />
			{:else if items.length === 0}
				<p>{t("added.vault.save.nothing")}</p>
			{:else}
				<ul class="grid grid-cols-3 gap-2">
					{#each items as item, index (item.origin)}
						<li>
							<VaultTile
								elsewhere
								src={item.thumb}
								video={item.video}
								still
								label={t(
									item.video
										? "added.vault.video"
										: "added.vault.photo",
									{ number: formatInteger(index + 1) },
								)}
								held={vault.holds(
									savable.group.id,
									item.origin,
								)}
								selected={chosen.has(item.origin)}
								disabled={saving}
								onclick={() => toggle(item.origin)}
							/>
						</li>
					{/each}
				</ul>
			{/if}
		</ResponsiveDialog.Body>
		{#if items.length > 0}
			<div class="flex flex-col gap-2 p-4 pb-safe-offset-4 sm:p-0">
				{#if saving}
					<VaultProgressBar />
				{:else}
					<Button
						size="lg"
						disabled={chosen.size === 0}
						onclick={() =>
							save(
								items.filter(({ origin }) =>
									chosen.has(origin),
								),
							)}
					>
						{chosen.size === 0
							? t("added.vault.save.action")
							: t("added.vault.save.some", {
									count: chosen.size,
								})}
					</Button>
					<Button
						size="lg"
						variant="secondary"
						onclick={() => save(items)}
					>
						{t("added.vault.save.album")}
					</Button>
				{/if}
				<Button
					variant="ghost"
					href="/settings/vault"
					onclick={() => (open = false)}
				>
					{t("added.vault.save.open")}
				</Button>
			</div>
		{/if}
	</ResponsiveDialog.Content>
</ResponsiveDialog.Root>
