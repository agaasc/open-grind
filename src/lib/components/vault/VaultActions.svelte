<script lang="ts">
	import ImageSquareIcon from "phosphor-svelte/lib/ImageSquareIcon";
	import ShareIcon from "phosphor-svelte/lib/ExportIcon";
	import UserIcon from "phosphor-svelte/lib/UserIcon";
	import TrashIcon from "phosphor-svelte/lib/TrashIcon";
	import { toast } from "svelte-sonner";

	import { Button } from "#lib/components/ui/button/index.ts";
	import { t } from "#lib/i18n/index.ts";
	import { describeVaultError } from "#lib/vault/describe.ts";
	import {
		setVaultSettings,
		vault,
		vaultSettings,
	} from "#lib/vault/vault.svelte.ts";

	let {
		ids,
		onprofile,
		ondone = () => {},
		class: className,
	}: {
		/** Which ones, asked for when a button is tapped. */
		ids: () => string[];
		/** Opens the profile they came from. */
		onprofile?: () => void;
		ondone?: () => void;
		class?: import("svelte/elements").ClassValue;
	} = $props();

	let busy = $state(false);
	let asking = $state<"photos" | "delete" | null>(null);

	async function run(work: () => Promise<void>) {
		asking = null;
		if (busy) return;
		busy = true;
		try {
			await work();
		} catch (error) {
			console.error(error);
			toast.error(describeVaultError(error));
		} finally {
			busy = false;
		}
	}

	const toPhotos = () =>
		run(async () => {
			setVaultSettings({ warned: true });
			await vault.letOut(ids(), "photos");
			toast.success(t("added.vault.photosSaved"));
			ondone();
		});
	const share = () =>
		run(async () => {
			if (await vault.letOut(ids(), "share")) ondone();
		});
	const remove = () =>
		run(async () => {
			await vault.remove(ids());
			ondone();
		});
</script>

<div class={className} data-slot="vault-actions">
	{#if asking === null}
		<div class="grid auto-cols-fr grid-flow-col gap-1">
			{#if onprofile}
				<Button
					variant="ghost"
					class="h-auto flex-col gap-1.5 py-2.5"
					onclick={onprofile}
				>
					<UserIcon class="size-6" />
					{t("added.vault.profile")}
				</Button>
			{/if}
			<Button
				variant="ghost"
				class="h-auto flex-col gap-1.5 py-2.5"
				disabled={busy}
				onclick={() => {
					if (vaultSettings().warned) void toPhotos();
					else asking = "photos";
				}}
			>
				<ImageSquareIcon class="size-6" />
				{t("added.vault.toPhotos")}
			</Button>
			<Button
				variant="ghost"
				class="h-auto flex-col gap-1.5 py-2.5"
				disabled={busy}
				onclick={share}
			>
				<ShareIcon class="size-6" />
				{t("added.vault.share")}
			</Button>
			<Button
				variant="ghost"
				class="h-auto flex-col gap-1.5 py-2.5 text-destructive"
				disabled={busy}
				onclick={() => (asking = "delete")}
			>
				<TrashIcon class="size-6" />
				{t("added.vault.delete")}
			</Button>
		</div>
	{:else}
		{@const dialog = `${asking}Dialog` as const}
		<!-- In place, because a dialog would lie under an open photo. -->
		<div
			role="group"
			aria-label={t(`added.vault.${dialog}.title`)}
			data-slot="vault-question"
			class="flex flex-col gap-3 rounded-3xl border bg-background p-4 text-center"
		>
			<p class="font-semibold">{t(`added.vault.${dialog}.title`)}</p>
			<p class="text-sm text-muted-foreground">
				{t(`added.vault.${dialog}.description`)}
			</p>
			<div class="grid grid-cols-2 gap-2">
				<Button variant="secondary" onclick={() => (asking = null)}>
					{t("common.actions.cancel")}
				</Button>
				{#if asking === "photos"}
					<Button onclick={toPhotos}>
						{t("added.vault.toPhotos")}
					</Button>
				{:else}
					<Button variant="destructive" onclick={remove}>
						{t("added.vault.delete")}
					</Button>
				{/if}
			</div>
		</div>
	{/if}
</div>
