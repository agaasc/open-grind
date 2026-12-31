<script lang="ts">
	import PlusIcon from "phosphor-svelte/lib/PlusIcon";
	import { untrack } from "svelte";
	import { toast } from "svelte-sonner";

	import MultilineField from "#lib/components/fields/MultilineField.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import * as ResponsiveDialog from "#lib/components/ui/responsive-dialog/index.ts";
	import { formatDate, formatInteger } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import { planNames, stayDays } from "#lib/meets/plan-text.svelte.ts";
	import {
		beginSession,
		changeStay,
		loggedIn,
	} from "#lib/meets/stay.svelte.ts";
	import { daysOf, type Stay } from "#lib/meets/stays.ts";
	import { dayKey, startOnDay } from "#lib/private-history/calendar.ts";
	import { verdictNames } from "#lib/private-history/describe.ts";
	import { type Verdict, verdicts } from "#lib/private-history/model.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import ChoiceChips from "./ChoiceChips.svelte";
	import MeetingEditor from "./MeetingEditor.svelte";
	import StarPicker from "./StarPicker.svelte";

	/** He has left: one word on all of it, instead of one after each time. */
	let { stay, open = $bindable() }: { stay: Stay; open: boolean } = $props();

	const MAX_NOTE = 2000;

	const only = $derived(
		stay.people.length === 1
			? privateHistory.personById(stay.people[0]!)
			: null,
	);
	const sessions = $derived(loggedIn(stay));
	/** Not before the first one, and not those that are still to come. */
	const days = $derived(daysOf(stay).filter((day) => day <= Date.now()));

	let stars = $state(0);
	let note = $state("");
	let verdict = $state<Verdict | null>(null);
	let saving = $state(false);
	$effect(() => {
		if (!open) return;
		untrack(() => {
			({ stars, note } = stay);
			verdict = only?.verdict ?? null;
		});
	});

	let logging = $state(false);
	let begun = $state.raw<ReturnType<typeof beginSession> | null>(null);
	function log(day: number) {
		begun = beginSession(stay, {
			kind: "sex",
			at: Math.min(startOnDay(new Date(day)), stay.until, Date.now()),
		});
		logging = true;
	}

	async function save() {
		if (saving) return;
		saving = true;
		try {
			await changeStay(stay, {
				...{ stars, note: note.trim(), outcome: "met" },
				until: Math.max(stay.at, Math.min(stay.until, Date.now())),
			});
			if (only !== null && verdict !== only.verdict)
				await privateHistory.updatePerson({
					id: only.id,
					details: { verdict },
				});
			open = false;
		} catch (error) {
			console.error(error);
			toast.error(t("added.private.errors.saveFailed"));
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
				<ResponsiveDialog.Title>
					{t("added.meets.stay.how", { name: planNames(stay) })}
				</ResponsiveDialog.Title>
				<ResponsiveDialog.Description>
					{stayDays(stay)}
				</ResponsiveDialog.Description>
			</ResponsiveDialog.Header>
			<ResponsiveDialog.Body
				class="flex min-h-0 flex-col gap-5 overflow-y-auto pt-1 pb-2"
				drawerClass="px-4"
				dialogClass="-mx-1 px-1"
			>
				<StarPicker bind:stars />
				{#if only !== null}
					<section class="flex flex-col gap-2">
						<h3 class="px-1 text-sm font-medium">
							{t("added.private.verdict.ask")}
						</h3>
						<ChoiceChips
							label={t("added.private.verdict.ask")}
							options={verdicts.map((value) => ({
								value,
								name: t(verdictNames[value]),
							}))}
							selected={verdict === null ? [] : [verdict]}
							onToggle={(value) =>
								(verdict = verdict === value ? null : value)}
						/>
					</section>
				{/if}
				<section class="flex flex-col gap-2" data-slot="stay-forgot">
					<h3 class="px-1 text-sm font-medium">
						{t("added.meets.stay.forgot")}
					</h3>
					<div
						class="flex flex-col divide-y divide-border rounded-3xl bg-card px-4"
					>
						{#each days as day (day)}
							<button
								type="button"
								class="flex min-h-12 items-center gap-3 text-start"
								onclick={() => log(day)}
							>
								<span class="flex-1 font-medium">
									{formatDate({
										date: day,
										preset: "weekdayMonthDay",
									})}
								</span>
								<span class="text-sm text-muted-foreground">
									{formatInteger(
										sessions.filter(
											({ at }) =>
												dayKey(at) === dayKey(day),
										).length,
									)}
								</span>
								<PlusIcon
									weight="bold"
									class="size-4 text-primary"
								/>
							</button>
						{/each}
					</div>
				</section>
				<MultilineField
					label={t("added.private.meeting.note")}
					maxLength={MAX_NOTE}
					bind:value={note}
				/>
			</ResponsiveDialog.Body>
			<ResponsiveDialog.Footer drawerClass="pt-0">
				<Button size="lg" aria-busy={saving} onclick={save}>
					{t("common.actions.save")}
				</Button>
			</ResponsiveDialog.Footer>
		</ResponsiveDialog.Content>
	{/snippet}
</ResponsiveDialog.Root>
<MeetingEditor meeting={null} {stay} start={begun} bind:open={logging} />
