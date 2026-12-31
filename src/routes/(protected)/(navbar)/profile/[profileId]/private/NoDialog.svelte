<script lang="ts">
	import { untrack } from "svelte";
	import { toast } from "svelte-sonner";

	import MultilineField from "#lib/components/fields/MultilineField.svelte";
	import ChoiceChips from "#lib/components/private-history/ChoiceChips.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import * as ResponsiveDialog from "#lib/components/ui/responsive-dialog/index.ts";
	import { t } from "#lib/i18n/index.ts";
	import { noNames, reasonNames } from "#lib/private-history/describe.ts";
	import type { NoReason, NoSayer } from "#lib/private-history/model.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import type { ProfileOfPerson } from "#lib/private-history/private-history-state.svelte.ts";

	const MAX_NOTE = 1000;
	const OFFERED: Record<NoSayer, NoReason[]> = {
		me: ["notMyType", "other"],
		him: ["noReply", "politeNo", "ghosted", "other"],
	};

	let {
		profile,
		by,
		open = $bindable(),
	}: {
		profile: ProfileOfPerson;
		by: NoSayer;
		open: boolean;
	} = $props();

	const person = $derived(privateHistory.person(profile.profileId));
	let reason = $state<NoReason | null>(null);
	let note = $state("");

	$effect(() => {
		if (!open) return;
		untrack(() => {
			reason = person?.no?.reason ?? null;
			note = person?.note ?? "";
		});
	});

	async function save() {
		try {
			await privateHistory.note({
				profile,
				details: { no: { by, reason }, note: note.trim() },
			});
			open = false;
		} catch (error) {
			console.error(error);
			toast.error(t("added.private.errors.saveFailed"));
		}
	}
</script>

<ResponsiveDialog.Root bind:open>
	{#snippet children()}
		<ResponsiveDialog.Content
			class="flex flex-col gap-4"
			dialogProps={{ showCloseButton: true }}
		>
			<ResponsiveDialog.Header drawerClass="p-0">
				<ResponsiveDialog.Title>
					{t(noNames[by])}
				</ResponsiveDialog.Title>
				<ResponsiveDialog.Description class="sr-only">
					{t("added.private.reason.description")}
				</ResponsiveDialog.Description>
			</ResponsiveDialog.Header>
			<ResponsiveDialog.Body
				class="flex flex-col gap-4 pt-1"
				drawerClass="px-4"
				dialogClass="-mx-1 px-1"
			>
				<ChoiceChips
					label={t("added.private.reason.description")}
					options={OFFERED[by].map((value) => ({
						value,
						name: t(reasonNames[value]),
					}))}
					selected={reason === null ? [] : [reason]}
					onToggle={(value) =>
						(reason = reason === value ? null : value)}
				/>
				<MultilineField
					label={t("added.private.reason.note")}
					bind:value={note}
					maxLength={MAX_NOTE}
				/>
			</ResponsiveDialog.Body>
			<ResponsiveDialog.Footer drawerClass="pt-0">
				<Button size="lg" onclick={save}>
					{t("common.actions.save")}
				</Button>
				<Button
					size="lg"
					variant="secondary"
					onclick={() => (open = false)}
				>
					{t("added.private.reason.skip")}
				</Button>
			</ResponsiveDialog.Footer>
		</ResponsiveDialog.Content>
	{/snippet}
</ResponsiveDialog.Root>
