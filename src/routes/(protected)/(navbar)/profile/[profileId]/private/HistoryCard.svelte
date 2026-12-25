<script lang="ts">
	import LockKeyIcon from "phosphor-svelte/lib/LockKeyIcon";

	import Stars from "#lib/components/private-history/Stars.svelte";
	import StatusIcon from "#lib/components/private-history/StatusIcon.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import {
		formatClockTime,
		formatDate,
		formatInteger,
		formatList,
	} from "#lib/i18n/format.ts";
	import { type PlainMessageKey, t } from "#lib/i18n/index.ts";
	import { statusNames } from "#lib/private-history/describe.ts";
	import {
		averageStars,
		type Doer,
		doers,
		type Meeting,
		type MeetingProtection,
	} from "#lib/private-history/model.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import type { Profile } from "#lib/model/users/profiles.ts";
	import MeetingEditor from "./MeetingEditor.svelte";
	import { profileOfPerson } from "./status-profile";

	const SHOWN_AT_FIRST = 3;
	const PROTECTIONS = {
		condom: "added.private.protection.condom",
		none: "added.private.protection.none",
		notNeeded: "added.private.protection.notNeeded",
	} as const satisfies Record<MeetingProtection, PlainMessageKey>;
	const DOERS = {
		me: "added.private.did.me",
		him: "added.private.did.him",
		both: "added.private.did.both",
	} as const satisfies Record<Doer, PlainMessageKey>;

	let { profile }: { profile: Profile } = $props();

	const person = $derived(privateHistory.person(profile.profileId));
	const meetings = $derived(
		person === null ? [] : privateHistory.meetingsWith(person.id),
	);
	const average = $derived(averageStars(meetings));
	// Someone who was never met only gets the card once he has a status for it.
	const shown = $derived(
		meetings.length > 0 || (person !== null && person.status !== null),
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
						{t("added.private.history.met", {
							count: meetings.length,
						})}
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
						<button
							type="button"
							class="flex w-full flex-col gap-1 py-3 text-start text-sm"
							aria-label={t("added.private.history.edit", {
								date: day(meeting.at),
							})}
							onclick={() => edit(meeting)}
						>
							<span
								class="flex items-center justify-between gap-2"
							>
								<span class="font-semibold">
									{day(meeting.at)}
								</span>
								{#if meeting.stars > 0}
									<Stars stars={meeting.stars} />
								{/if}
							</span>
							{#if meeting.protection !== null}
								<span
									class={[
										"self-start rounded-full px-2.5 py-0.5 text-xs font-semibold",
										{
											"bg-sky-950 text-sky-200":
												meeting.protection === "condom",
											"bg-orange-950 text-orange-200":
												meeting.protection === "none",
											"bg-muted text-foreground":
												meeting.protection ===
												"notNeeded",
										},
									]}
								>
									{t(PROTECTIONS[meeting.protection])}
								</span>
							{/if}
							{#each doers as doer (doer)}
								{#if meeting.did[doer].length > 0}
									<span>
										<span class="text-muted-foreground">
											{t(DOERS[doer])}
										</span>
										<span translate="no">
											{formatList(meeting.did[doer])}
										</span>
									</span>
								{/if}
							{/each}
							<span
								class="text-xs text-muted-foreground"
								translate="no"
							>
								{[
									meeting.place,
									meeting.address,
									formatClockTime(meeting.at),
								]
									.filter((part) => part !== "")
									.join(", ")}
							</span>
							{#if meeting.note !== ""}
								<span
									class="line-clamp-3 wrap-anywhere"
									translate="no">{meeting.note}</span
								>
							{/if}
						</button>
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
		{#if person.status === "met" || person.status === "dating" || meetings.length > 0}
			<Button size="lg" onclick={() => edit(null)}>
				{t("added.private.history.add")}
			</Button>
		{/if}
	</section>
	<MeetingEditor
		profile={profileOfPerson(profile)}
		meeting={edited}
		bind:open={editing}
	/>
{/if}
