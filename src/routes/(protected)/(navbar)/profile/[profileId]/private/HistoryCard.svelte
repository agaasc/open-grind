<script lang="ts">
	import CaretRightIcon from "phosphor-svelte/lib/CaretRightIcon";
	import LockKeyIcon from "phosphor-svelte/lib/LockKeyIcon";

	import ProfileHealth from "#lib/components/health/ProfileHealth.svelte";
	import FitReasons from "#lib/components/private-history/FitReasons.svelte";
	import MeetingEditor from "#lib/components/private-history/MeetingEditor.svelte";
	import MeetingRow from "#lib/components/private-history/MeetingRow.svelte";
	import PlanEditor from "#lib/components/private-history/PlanEditor.svelte";
	import PlanSummary from "#lib/components/private-history/PlanSummary.svelte";
	import Stars from "#lib/components/private-history/Stars.svelte";
	import StatusIcon from "#lib/components/private-history/StatusIcon.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { formatDate, formatInteger } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import {
		describeBody,
		noNames,
		reasonNames,
		relationNames,
		stepNames,
		verdictNames,
	} from "#lib/private-history/describe.ts";
	import {
		averageStars,
		isMeet,
		type Meeting,
	} from "#lib/private-history/model.ts";
	import { nextPlanWith, planInShort } from "#lib/meets/plan-text.svelte.ts";
	import { matchFor } from "#lib/meets/match.svelte.ts";
	import { isNoted } from "#lib/private-history/people.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import type { Profile } from "#lib/model/users/profiles.ts";

	const SHOWN_AT_FIRST = 3;

	let { profile }: { profile: Profile } = $props();

	const person = $derived(privateHistory.person(profile.profileId));
	const meetings = $derived(
		person === null ? [] : privateHistory.meetingsWith(person.id),
	);
	const average = $derived(averageStars(meetings));
	const met = $derived(meetings.filter(isMeet).length);
	// Someone who was never met only gets the card once something is noted.
	const history = $derived(
		meetings.length > 0 || (person !== null && isNoted(person)),
	);
	const plan = $derived(person === null ? null : nextPlanWith(person.id));
	let showsPlan = $state(false);
	let planning = $state(false);
	const match = $derived(
		matchFor({
			profileId: profile.profileId,
			metres: profile.distance,
			shown: profile,
		}),
	);
	const mark = $derived(
		person === null ? null : privateHistory.markOfPerson(person),
	);

	let all = $state(false);
	let editing = $state(false);
	let edited = $state.raw<Meeting | null>(null);

	const day = (at: number) =>
		formatDate({ date: new Date(at), preset: "monthDayYear" });

	function edit(meeting: Meeting | null) {
		edited = meeting;
		editing = true;
	}
</script>

{#if history || match !== null}
	<section
		data-slot="private-history"
		aria-label={t("added.private.history.title")}
		class={[
			"mt-4 flex flex-col gap-3 rounded-3xl border border-primary/30 bg-primary/8 p-4",
			person?.no && "opacity-60",
		]}
	>
		<div class="flex items-center justify-between gap-3">
			<h2 class="flex items-center gap-2 font-semibold">
				<LockKeyIcon weight="bold" class="size-4.5 text-primary" />
				{t("added.private.history.title")}
				{#if mark !== null}
					<StatusIcon status={mark} />
				{/if}
			</h2>
			<span class="text-xs text-muted-foreground">
				{t("added.private.history.onlyYou")}
			</span>
		</div>
		{#if plan !== null}
			<button
				type="button"
				class="flex min-h-12 items-center gap-2 rounded-2xl bg-card px-4 text-start font-semibold"
				onclick={() => (showsPlan = true)}
			>
				<StatusIcon status="planned" class="size-5" />
				<span class="flex-1">{planInShort(plan)}</span>
				<CaretRightIcon weight="bold" class="size-4" />
			</button>
		{/if}
		{#if person !== null}
			<ProfileHealth profileId={profile.profileId} personId={person.id} />
		{/if}
		{#if match !== null}
			<FitReasons {match} metres={profile.distance} />
		{/if}
		{#if person !== null && history}
			<div class="flex flex-wrap gap-1.5 text-sm font-medium">
				{#each [person.relation && relationNames[person.relation], person.step && stepNames[person.step], person.verdict && verdictNames[person.verdict]].filter((name) => name !== null) as name (name)}
					<span class="rounded-full bg-secondary px-3 py-1">
						{t(name)}
					</span>
				{/each}
				{#if person.no !== null}
					<span class="rounded-full bg-secondary px-3 py-1">
						{[
							t(noNames[person.no.by]),
							...(person.no.reason === null
								? []
								: [t(reasonNames[person.no.reason])]),
							...(person.no.at === null
								? []
								: [day(person.no.at)]),
						].join(", ")}
					</span>
				{/if}
			</div>
			{#if person.note !== ""}
				<p
					class="text-sm wrap-anywhere whitespace-pre-line"
					translate="no"
				>
					{person.note}
				</p>
			{/if}
			{#if describeBody(person.body) !== ""}
				<p class="text-sm">{describeBody(person.body)}</p>
			{/if}
			<div class="flex items-center gap-3">
				{#if average !== null}
					<span
						class="text-4xl leading-none font-semibold text-primary"
					>
						{average.toLocaleString(undefined, {
							maximumFractionDigits: 1,
							minimumFractionDigits: 1,
						})}
					</span>
				{/if}
				<div class="flex flex-col gap-1 text-sm">
					{#if average !== null}
						<Stars stars={average} class="size-4" />
					{/if}
					{#if meetings[0]}
						<span>
							{met > 0
								? t("added.private.history.met", { count: met })
								: t("added.private.history.onlyHi")}
						</span>
						<span class="text-muted-foreground">
							{t("added.private.history.last", {
								date: day(meetings[0].at),
							})}
						</span>
					{:else}
						<span class="text-muted-foreground">
							{t("added.private.history.none")}
						</span>
					{/if}
				</div>
			</div>
			{#if meetings.length > 0}
				<ul class="flex flex-col">
					{#each all ? meetings : meetings.slice(0, SHOWN_AT_FIRST) as meeting (meeting.id)}
						<li class="border-t border-primary/20">
							<MeetingRow
								{meeting}
								personId={person.id}
								onclick={() => edit(meeting)}
							/>
						</li>
					{/each}
				</ul>
			{/if}
			{#if !all && meetings.length > SHOWN_AT_FIRST}
				<Button variant="ghost" onclick={() => (all = true)}>
					{t("added.private.history.showAll", {
						total: formatInteger(meetings.length),
					})}
				</Button>
			{/if}
			{#if person.no === null}
				<div class="grid grid-cols-2 gap-2">
					<Button size="lg" onclick={() => (planning = true)}>
						{t("added.meets.plan.title")}
					</Button>
					<Button
						size="lg"
						variant="secondary"
						onclick={() => edit(null)}
					>
						{t("added.private.history.add")}
					</Button>
				</div>
			{/if}
		{/if}
	</section>
	{#if plan !== null}
		<PlanSummary {plan} bind:open={showsPlan} />
	{/if}
	<PlanEditor
		startPeople={person === null ? [] : [person.id]}
		plan={null}
		bind:open={planning}
	/>
	<MeetingEditor
		startPeople={person === null ? [] : [person.id]}
		meeting={edited}
		bind:open={editing}
	/>
{/if}
