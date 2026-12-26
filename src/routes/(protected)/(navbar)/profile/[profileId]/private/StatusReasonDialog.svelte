<script lang="ts">
	import { untrack } from "svelte";
	import { toast } from "svelte-sonner";

	import MultilineField from "#lib/components/fields/MultilineField.svelte";
	import ChoiceChips from "#lib/components/private-history/ChoiceChips.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import * as ResponsiveDialog from "#lib/components/ui/responsive-dialog/index.ts";
	import { type PlainMessageKey, t } from "#lib/i18n/index.ts";
	import { statusNames } from "#lib/private-history/describe.ts";
	import {
		type PersonStatus,
		type StatusReason,
	} from "#lib/private-history/model.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import type { ProfileOfPerson } from "#lib/private-history/private-history-state.svelte.ts";

	const MAX_NOTE = 1000;
	const REASONS = {
		noReply: "added.private.reason.noReply",
		politeNo: "added.private.reason.politeNo",
		ghosted: "added.private.reason.ghosted",
		notMyType: "added.private.reason.notMyType",
		other: "added.private.reason.other",
	} as const satisfies Record<StatusReason, PlainMessageKey>;
	const OFFERED: Record<PersonStatus, StatusReason[]> = {
		met: [],
		prospective: [],
		dating: [],
		notForMe: ["notMyType", "other"],
		notIntoMe: ["noReply", "politeNo", "ghosted", "other"],
	};

	let {
		profile,
		status,
		open = $bindable(),
	}: {
		profile: ProfileOfPerson;
		status: PersonStatus;
		open: boolean;
	} = $props();

	const person = $derived(privateHistory.person(profile.profileId));
	const meetings = $derived(
		person === null ? 0 : privateHistory.meetingsWith(person.id).length,
	);
	let reason = $state<StatusReason | null>(null);
	let note = $state("");

	$effect(() => {
		if (!open) return;
		untrack(() => {
			reason = person?.reason ?? null;
			note = person?.note ?? "";
		});
	});

	async function save() {
		try {
			await privateHistory.setStatus({
				profile,
				status,
				reason,
				note: note.trim(),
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
					{t(statusNames[status])}
				</ResponsiveDialog.Title>
				<ResponsiveDialog.Description>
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
					options={OFFERED[status].map((value) => ({
						value,
						name: t(REASONS[value]),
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
				{#if meetings > 0}
					<p class="text-sm text-muted-foreground">
						{t("added.private.reason.kept", { count: meetings })}
					</p>
				{/if}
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
