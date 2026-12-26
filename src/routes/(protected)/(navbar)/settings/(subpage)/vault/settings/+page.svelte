<script lang="ts">
	import { preferencesSnapshot } from "#lib/app-data/preferences.svelte.ts";
	import { choosePart } from "#lib/archive/choose-part.ts";
	import { chosenParts } from "#lib/archive/parts.ts";
	import { toast } from "svelte-sonner";

	import { sharedFolder } from "#lib/archive/sync.svelte.ts";
	import { describeCacheSize } from "#lib/chat-cache/describe.ts";
	import * as AlertDialog from "#lib/components/ui/alert-dialog/index.ts";
	import { Button } from "#lib/components/ui/button/index.ts";
	import SwitchField from "#lib/components/ui/switch-field/SwitchField.svelte";
	import VaultGate from "#lib/components/vault/VaultGate.svelte";
	import { t } from "#lib/i18n/index.ts";
	import { describeVaultError } from "#lib/vault/describe.ts";
	import { sizeOf } from "#lib/vault/model.ts";
	import {
		setVaultSettings,
		vault,
		vaultSettings,
	} from "#lib/vault/vault.svelte.ts";

	let confirming = $state(false);

	const settings = $derived(vaultSettings());
	const spaces = $derived(
		(["mine", "received"] as const).map((source) => ({
			source,
			items: vault.items.filter(({ group }) => group.source === source),
		})),
	);

	async function empty() {
		confirming = false;
		try {
			await vault.remove(vault.items.map(({ id }) => id));
		} catch (error) {
			console.error(error);
			toast.error(describeVaultError(error));
		}
	}
</script>

<VaultGate>
	<SwitchField
		title={t("added.vault.lock.title")}
		description={t("added.vault.lock.description")}
		bind:checked={
			() => settings.lockOnLeave,
			(lockOnLeave) => setVaultSettings({ lockOnLeave })
		}
	/>
	<SwitchField
		title={t("added.vault.cover.title")}
		description={t("added.vault.cover.description")}
		bind:checked={
			() => settings.cover, (cover) => setVaultSettings({ cover })
		}
	/>
	<SwitchField
		title={t("added.vault.backup.title")}
		description={t("added.vault.backup.description", {
			size: describeCacheSize(sizeOf(vault.items)),
		})}
		bind:checked={
			() =>
				chosenParts(preferencesSnapshot().backupLeavesOut).has("vault"),
			(chosen) => void choosePart({ part: "vault", chosen })
		}
	/>
	<SwitchField
		title={t("added.vault.sync.title")}
		description={t(
			sharedFolder.folder === null
				? "added.vault.sync.noFolder"
				: "added.vault.sync.description",
		)}
		disabled={sharedFolder.folder === null && !settings.sync}
		bind:checked={
			() => settings.sync,
			(sync) => {
				setVaultSettings({ sync });
				void sharedFolder.sync();
			}
		}
	/>
	<section class="flex flex-col gap-2">
		<h2 class="px-1 text-sm font-medium text-muted-foreground">
			{t("added.vault.space")}
		</h2>
		<dl class="flex flex-col divide-y rounded-xl border">
			{#each spaces as { source, items } (source)}
				<div
					class="flex items-center justify-between gap-3 p-4 text-sm"
				>
					<dt class="flex flex-col">
						<span class="font-medium">
							{t(`added.vault.${source}`)}
						</span>
						<span class="text-muted-foreground">
							{t("added.vault.items", { count: items.length })}
						</span>
					</dt>
					<dd>{describeCacheSize(sizeOf(items))}</dd>
				</div>
			{/each}
		</dl>
	</section>
	<Button
		size="lg"
		variant="destructive"
		disabled={vault.items.length === 0}
		onclick={() => (confirming = true)}
	>
		{t("added.vault.emptyAction")}
	</Button>
</VaultGate>

<AlertDialog.Root bind:open={confirming}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>
				{t("added.vault.deleteDialog.empty")}
			</AlertDialog.Title>
			<AlertDialog.Description>
				{t("added.vault.deleteDialog.emptyDescription")}
			</AlertDialog.Description>
		</AlertDialog.Header>
		<AlertDialog.Footer>
			<AlertDialog.Cancel>{t("common.actions.cancel")}</AlertDialog.Cancel
			>
			<AlertDialog.Action variant="destructive" onclick={empty}>
				{t("added.vault.delete")}
			</AlertDialog.Action>
		</AlertDialog.Footer>
	</AlertDialog.Content>
</AlertDialog.Root>
