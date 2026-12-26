<script lang="ts">
	import LinkIcon from "phosphor-svelte/lib/LinkIcon";
	import LockKeyIcon from "phosphor-svelte/lib/LockKeyIcon";

	import MeetingEditor from "#lib/components/private-history/MeetingEditor.svelte";
	import MeetingRow from "#lib/components/private-history/MeetingRow.svelte";
	import Stars from "#lib/components/private-history/Stars.svelte";
	import StatusIcon from "#lib/components/private-history/StatusIcon.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { formatDate, formatInteger } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import {
		describeBody,
		relationNames,
		statusNames,
	} from "#lib/private-history/describe.ts";
	import { averageStars, type Meeting } from "#lib/private-history/model.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import type { Profile } from "#lib/model/users/profiles.ts";

	import ChooseFromJournal from "./ChooseFromJournal.svelte";
	import { profileOfPerson } from "./status-profile";

	const SHOWN_AT_FIRST = 3;

	let { profile }: { profile: Profile } = $props();

	const person = $derived(privateHistory.person(profile.profileId));
	const meetings = $derived(
		person === null ? [] : privateHistory.meetingsWith(person.id),
	);
	const average = $derived(averageStars(meetings));
	const met = $derived(meetings.filter(({ type }) => type !== "hi").length);
	// Someone who was never met only gets the card once he has a status for it.
	const shown = $derived(
		meetings.length > 0 ||
			(person !== null &&
				(person.status !== null || person.relation !== null)),
	);

	let all = $state(false);
	let editing = $state(false);
	let choosing = $state(false);
	let edited = $state.raw<Meeting | null>(null);

	const day = (at: number) =>
		formatDate({ date: new Date(at), preset: "monthDayYear" });

	function edit(meeting: Meeting | null) {
		edited = meeting;
		editing = true;
	}
</script>

{#if person && shown}
	<section
		data-slot="private-history"
		aria-label={t("added.private.history.title")}
		class="mt-4 flex flex-col gap-3 rounded-3xl border border-primary/30 bg-primary/8 p-4"
	>
		<div class="flex items-center justify-between gap-3">
			<h2 class="flex items-center gap-2 font-semibold">
				<LockKeyIcon weight="bold" class="size-4.5 text-primary" />
				{t("added.private.history.title")}
			</h2>
			<span class="text-xs text-muted-foreground">
				{t("added.private.history.onlyYou")}
			</span>
		</div>
		{#if person.relation !== null}
			<span class="flex items-center gap-2 text-sm font-medium">
				<StatusIcon status={person.relation} named={false} />
				{t(relationNames[person.relation])}
			</span>
		{/if}
		{#if person.status !== null}
			<div class="flex flex-col gap-1 text-sm">
				<span class="flex items-center gap-2 font-medium">
					<StatusIcon status={person.status} named={false} />
					{t(statusNames[person.status])}
					{#if person.statusAt !== null}
						<span class="font-normal text-muted-foreground">
							{t("added.private.history.since", {
								date: day(person.statusAt),
							})}
						</span>
					{/if}
				</span>
				{#if person.note !== ""}
					<p class="wrap-anywhere whitespace-pre-line" translate="no">
						{person.note}
					</p>
				{/if}
			</div>
		{/if}
		{#if describeBody(person.body) !== ""}
			<p class="text-sm">{describeBody(person.body)}</p>
		{/if}
		<div class="flex items-center gap-3">
			{#if average !== null}
				<span class="text-4xl leading-none font-semibold text-primary">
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
		{#if meetings.length > 0 || person.relation !== null || ["met", "prospective", "dating"].includes(person.status ?? "")}
			<Button size="lg" onclick={() => edit(null)}>
				{t("added.private.history.add")}
			</Button>
		{/if}
		{#if meetings.length === 0 && privateHistory.personCount > 1}
			<Button variant="secondary" onclick={() => (choosing = true)}>
				<LinkIcon weight="bold" />
				{t("added.private.fromJournal.action")}
			</Button>
		{/if}
	</section>
	<ChooseFromJournal
		profile={profileOfPerson(profile)}
		bind:open={choosing}
	/>
	<MeetingEditor
		startPeople={[person.id]}
		meeting={edited}
		bind:open={editing}
	/>
{/if}
