<script lang="ts">
	import QuestionIcon from "phosphor-svelte/lib/QuestionIcon";
	import { toast } from "svelte-sonner";

	import WhoWasItList from "#lib/components/private-history/WhoWasItList.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import * as ResponsiveDialog from "#lib/components/ui/responsive-dialog/index.ts";
	import { formatClockTime, formatDate } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import type { Meeting } from "#lib/private-history/model.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import type { ProfileOfPerson } from "#lib/private-history/private-history-state.svelte.ts";

	let {
		personId,
		meetings,
	}: { personId: string; meetings: readonly Meeting[] } = $props();

	let open = $state(false);
	let busy = $state(false);

	async function link(profile: ProfileOfPerson) {
		if (busy) return;
		busy = true;
		try {
			await privateHistory.link({ personId, profile });
			open = false;
			toast.success(t("added.private.person.linked"));
		} catch (error) {
			console.error(error);
			toast.error(t("added.private.errors.saveFailed"));
		} finally {
			busy = false;
		}
	}
</script>

{#if meetings[0]}
	{@const { at } = meetings[0]}
	<Button size="lg" onclick={() => (open = true)}>
		<QuestionIcon weight="bold" />
		{t("added.private.who.title")}
	</Button>
	<ResponsiveDialog.Root bind:open>
		{#snippet children()}
			<ResponsiveDialog.Content
				class="flex max-h-[85dvh] flex-col gap-4"
				dialogProps={{ showCloseButton: true }}
			>
				<ResponsiveDialog.Header drawerClass="p-0">
					<ResponsiveDialog.Title>
						{t("added.private.who.title")}
					</ResponsiveDialog.Title>
					<ResponsiveDialog.Description>
						{meetings.length === 1
							? t("added.private.who.meeting", {
									date: formatDate({
										date: new Date(at),
										preset: "monthDayYear",
									}),
									time: formatClockTime(at),
								})
							: t("added.private.who.meetings", {
									count: meetings.length,
								})}
					</ResponsiveDialog.Description>
				</ResponsiveDialog.Header>
				<ResponsiveDialog.Body
					class="min-h-0 overflow-y-auto pb-4"
					drawerClass="px-4"
				>
					<WhoWasItList
						meetings={meetings.map((meeting) => meeting.at)}
						present={(meetings[0]?.people ?? []).filter((id) =>
							meetings.every(({ people }) => people.includes(id)),
						)}
						disabled={busy}
						onchoose={(profile) => void link(profile)}
						onnone={() => (open = false)}
					/>
				</ResponsiveDialog.Body>
			</ResponsiveDialog.Content>
		{/snippet}
	</ResponsiveDialog.Root>
{/if}
