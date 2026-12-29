<script lang="ts">
	import type { Snippet } from "svelte";
	import { toast } from "svelte-sonner";

	import { Button } from "#lib/components/ui/button/index.ts";
	import * as ResponsiveDialog from "#lib/components/ui/responsive-dialog/index.ts";
	import { t } from "#lib/i18n/index.ts";

	/** One window of the Health tab, with Save below. */
	let {
		open = $bindable(),
		title,
		onsave,
		canSave = true,
		removeLabel,
		onremove,
		children,
	}: {
		open: boolean;
		title: string;
		onsave?: () => Promise<unknown>;
		canSave?: boolean;
		removeLabel?: string;
		onremove?: () => void;
		children: Snippet;
	} = $props();
	let saving = $state(false);

	async function save() {
		if (saving || onsave === undefined) return;
		saving = true;
		try {
			await onsave();
			open = false;
		} catch (error) {
			console.error(error);
			toast.error(t("added.health.error"));
		} finally {
			saving = false;
		}
	}
</script>

<ResponsiveDialog.Root bind:open dismissible={!saving}>
	{#snippet children()}
		<ResponsiveDialog.Content
			class="flex max-h-[92dvh] flex-col gap-4"
			dialogProps={{ showCloseButton: true }}
		>
			<ResponsiveDialog.Header drawerClass="p-0">
				<ResponsiveDialog.Title>{title}</ResponsiveDialog.Title>
			</ResponsiveDialog.Header>
			<ResponsiveDialog.Body
				class="flex min-h-0 flex-col gap-4 overflow-y-auto pt-1 pb-2"
				drawerClass="px-4"
				dialogClass="-mx-1 px-1"
			>
				{@render inside()}
				{#if onremove && removeLabel}
					<Button
						variant="ghost"
						class="self-center text-destructive"
						onclick={onremove}
					>
						{removeLabel}
					</Button>
				{/if}
			</ResponsiveDialog.Body>
			{#if onsave}
				<ResponsiveDialog.Footer drawerClass="pt-0">
					<Button
						size="lg"
						aria-busy={saving}
						disabled={!canSave}
						onclick={save}
					>
						{t("added.health.save")}
					</Button>
				</ResponsiveDialog.Footer>
			{/if}
		</ResponsiveDialog.Content>
	{/snippet}
</ResponsiveDialog.Root>

{#snippet inside()}
	{@render children()}
{/snippet}
