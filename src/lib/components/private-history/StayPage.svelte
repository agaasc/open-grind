<script lang="ts">
	import PencilSimpleIcon from "phosphor-svelte/lib/PencilSimpleIcon";
	import PlusIcon from "phosphor-svelte/lib/PlusIcon";
	import { toast } from "svelte-sonner";

	import { Button } from "#lib/components/ui/button/index.ts";
	import SwitchField from "#lib/components/ui/switch-field/SwitchField.svelte";
	import {
		formatClockTime,
		formatDate,
		formatInteger,
		formatList,
	} from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import { planNames, stayDays } from "#lib/meets/plan-text.svelte.ts";
	import {
		beginSession,
		changeStay,
		loggedIn,
	} from "#lib/meets/stay.svelte.ts";
	import {
		isRunning,
		isStay,
		nightsOf,
		starsOf,
		timesSex,
	} from "#lib/meets/stays.ts";
	import { dayKey } from "#lib/private-history/calendar.ts";
	import {
		kindNames,
		protectionNames,
	} from "#lib/private-history/describe.ts";
	import { nameOfPerson } from "#lib/private-history/face.svelte.ts";
	import type { Meeting } from "#lib/private-history/model.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import { getNow } from "#lib/util/now.ts";
	import MeetingEditor from "./MeetingEditor.svelte";
	import PersonPhoto from "./PersonPhoto.svelte";
	import PlanEditor from "./PlanEditor.svelte";
	import Stars from "./Stars.svelte";
	import StayEnd from "./StayEnd.svelte";

	/** All that was in several days with someone, day by day. */
	let { planId }: { planId: string } = $props();

	const plan = $derived(privateHistory.planById(planId));
	const stay = $derived(plan !== null && isStay(plan) ? plan : null);
	const first = $derived(privateHistory.personById(stay?.people[0] ?? ""));
	const sessions = $derived(stay === null ? [] : loggedIn(stay));
	const days = $derived([
		...Map.groupBy(sessions, ({ at }) => dayKey(at)).entries(),
	]);
	const dates = $derived(
		sessions.filter(({ what }) => what.includes("date")).length,
	);
	const running = $derived(stay !== null && isRunning(stay, getNow()));
	const stars = $derived(stay === null ? null : starsOf(stay, sessions));

	let editing = $state(false);
	let edited = $state.raw<Meeting | null>(null);
	let begun = $state.raw<ReturnType<typeof beginSession> | null>(null);
	let changing = $state(false);
	let ending = $state(false);

	function edit(meeting: Meeting) {
		begun = null;
		edited = meeting;
		editing = true;
	}
	function log() {
		if (stay === null) return;
		edited = null;
		begun = beginSession(stay, {
			kind: "sex",
			at: Math.max(
				stay.at,
				Math.min(stay.until, Math.floor(Date.now() / 60_000) * 60_000),
			),
		});
		editing = true;
	}
	const about = ({ what, protection, did }: Meeting): string =>
		formatList([
			...what
				.filter((kind) => kind !== "sex" || protection === null)
				.map((kind) => t(kindNames[kind])),
			...(protection === null ? [] : [t(protectionNames[protection])]),
			...did,
		]);
	const change = (part: Parameters<typeof changeStay>[1]) => {
		if (stay === null) return;
		changeStay(stay, part).catch((error: unknown) => {
			console.error(error);
			toast.error(t("added.private.errors.saveFailed"));
		});
	};
</script>

{#snippet number(value: string, name: string)}
	<div
		class="flex flex-1 flex-col-reverse justify-end gap-0.5 rounded-2xl bg-card p-3"
	>
		<dt class="text-xs text-muted-foreground">{name}</dt>
		<dd class="text-xl font-semibold">{value}</dd>
	</div>
{/snippet}

{#if stay !== null}
	<div class="flex flex-col gap-4" data-slot="stay-page">
		<div class="flex items-center gap-3.5">
			<PersonPhoto
				name={nameOfPerson(first)}
				photo={first?.photo ?? null}
				own={first}
				class="size-16"
			/>
			<div class="flex min-w-0 flex-1 flex-col gap-0.5">
				<h2 class="truncate text-xl font-semibold" translate="no">
					{planNames(stay)}
				</h2>
				<span class="text-sm">{stayDays(stay)}</span>
				<span class="truncate text-sm text-muted-foreground">
					{[
						stay.place,
						t("added.meets.stay.nights", {
							count: nightsOf(stay),
						}),
					]
						.filter((part) => part !== "")
						.join(", ")}
				</span>
			</div>
			<Button
				variant="secondary"
				size="icon-lg"
				aria-label={t("added.meets.plan.change")}
				onclick={() => (changing = true)}
			>
				<PencilSimpleIcon weight="bold" class="size-5" />
			</Button>
		</div>
		{#if sessions.length > 0}
			<dl class="flex gap-2">
				{@render number(
					formatInteger(timesSex(sessions)),
					t("added.meets.stay.timesSex"),
				)}
				{#if dates > 0}
					{@render number(
						formatInteger(dates),
						t("added.meets.stay.dates"),
					)}
				{/if}
				{#if stars !== null}
					{@render number(
						stars.toLocaleString(undefined, {
							maximumFractionDigits: 1,
						}),
						t("added.meets.stay.stars"),
					)}
				{/if}
			</dl>
		{/if}
		{#if stay.note !== ""}
			<p class="wrap-anywhere whitespace-pre-line" translate="no">
				{stay.note}
			</p>
		{/if}
		{#each days as [day, those] (day)}
			<section class="flex flex-col gap-1.5" data-slot="stay-day">
				<h3 class="px-1 font-semibold">
					{formatDate({
						date: those[0]!.at,
						preset: "weekdayMonthDay",
					})}
				</h3>
				<div
					class="flex flex-col divide-y divide-border rounded-3xl bg-card px-4"
				>
					{#each those.toReversed() as meeting (meeting.id)}
						<button
							type="button"
							class="flex min-h-12 items-center gap-3 py-2 text-start text-sm"
							onclick={() => edit(meeting)}
						>
							<span
								class="w-17 shrink-0 font-semibold text-primary"
							>
								{formatClockTime(meeting.at)}
							</span>
							<span class="min-w-0 flex-1 truncate">
								{about(meeting)}
							</span>
							{#if meeting.stars > 0}
								<Stars stars={meeting.stars} />
							{/if}
						</button>
					{/each}
				</div>
			</section>
		{:else}
			<p class="py-4 text-center text-muted-foreground" role="status">
				{t("added.meets.stay.nothing")}
			</p>
		{/each}
		{#if stay.at <= getNow()}
			<div class="flex gap-2">
				<Button size="lg" class="flex-1" onclick={log}>
					<PlusIcon weight="bold" />
					{t("added.meets.stay.log")}
				</Button>
				<Button
					size="lg"
					variant="secondary"
					class="flex-1"
					onclick={() => (ending = true)}
				>
					{t(
						running
							? "added.meets.stay.left"
							: "added.meets.stay.rate",
					)}
				</Button>
			</div>
		{/if}
		{#if stay.outcome === null && stay.until > getNow()}
			<SwitchField
				title={t("added.meets.stay.askEach")}
				bind:checked={
					() => stay.askToLog, (askToLog) => change({ askToLog })
				}
			/>
		{/if}
	</div>
	<MeetingEditor meeting={edited} {stay} start={begun} bind:open={editing} />
	<PlanEditor plan={stay} bind:open={changing} />
	<StayEnd {stay} bind:open={ending} />
{/if}
