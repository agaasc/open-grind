<script lang="ts">
	import ScanSmileyIcon from "phosphor-svelte/lib/ScanSmileyIcon";
	import { onMount, type Snippet } from "svelte";
	import { toast } from "svelte-sonner";

	import * as AlertDialog from "#lib/components/ui/alert-dialog/index.ts";
	import { Button } from "#lib/components/ui/button/index.ts";
	import Spinner from "#lib/components/ui/spinner/spinner.svelte";
	import { t } from "#lib/i18n/index.ts";
	import { PrivateHistoryError } from "#lib/private-history/store.ts";
	import { describeVaultError } from "#lib/vault/describe.ts";
	import { vault } from "#lib/vault/vault.svelte.ts";

	let { children }: { children: Snippet } = $props();

	let lost = $state(false);
	let confirming = $state(false);

	async function unlock() {
		try {
			await vault.unlock();
			lost = false;
		} catch (error) {
			console.error(error);
			if (
				error instanceof PrivateHistoryError &&
				error.kind === "keyLost"
			)
				lost = true;
			else toast.error(describeVaultError(error));
		}
	}

	async function startOver() {
		confirming = false;
		try {
			await vault.startOver();
			await unlock();
		} catch (error) {
			console.error(error);
			toast.error(describeVaultError(error));
		}
	}

	onMount(() => void unlock());
</script>

{#if vault.open}
	{@render children()}
{:else}
	<div
		data-slot="vault-locked"
		class="m-auto flex flex-col items-center gap-4 px-4 py-16 text-center"
	>
		<span class="rounded-4xl bg-primary/10 p-6 text-primary">
			<ScanSmileyIcon class="size-12" />
		</span>
		<h2 class="text-xl font-semibold">
			{t(lost ? "added.vault.startOver.title" : "added.vault.locked")}
		</h2>
		<p class="text-muted-foreground">
			{t(
				lost
					? "added.vault.startOver.description"
					: "added.vault.lockedNote",
			)}
		</p>
		{#if lost}
			<Button
				size="lg"
				variant="destructive"
				class="w-full"
				onclick={() => (confirming = true)}
			>
				{t("added.vault.startOver.action")}
			</Button>
		{:else}
			<Button
				size="lg"
				class="w-full"
				disabled={vault.opening}
				aria-busy={vault.opening}
				onclick={unlock}
			>
				{#if vault.opening}<Spinner />{/if}
				{t("added.vault.unlock")}
			</Button>
		{/if}
	</div>
{/if}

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
			<AlertDialog.Action variant="destructive" onclick={startOver}>
				{t("added.vault.startOver.action")}
			</AlertDialog.Action>
		</AlertDialog.Footer>
	</AlertDialog.Content>
</AlertDialog.Root>
