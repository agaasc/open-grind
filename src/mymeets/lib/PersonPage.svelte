<script lang="ts">
	import CaretRightIcon from "phosphor-svelte/lib/CaretRightIcon";
	import ChatIcon from "phosphor-svelte/lib/ChatIcon";
	import PlusIcon from "phosphor-svelte/lib/PlusIcon";

	import PersonFields from "#og/(protected)/(navbar)/settings/(subpage)/history/[personId]/PersonFields.svelte";
	import PersonPicture from "#og/(protected)/(navbar)/settings/(subpage)/history/[personId]/PersonPicture.svelte";
	import MatchBadge from "#lib/components/private-history/MatchBadge.svelte";
	import MeetingEditor from "#lib/components/private-history/MeetingEditor.svelte";
	import MeetingRow from "#lib/components/private-history/MeetingRow.svelte";
	import PrivateAlbum from "#lib/components/private-history/PrivateAlbum.svelte";
	import Stars from "#lib/components/private-history/Stars.svelte";
	import StayRow from "#lib/components/private-history/StayRow.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { formatInteger } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import { matchFor } from "#lib/meets/match.svelte.ts";
	import { staysWith } from "#lib/meets/stay.svelte.ts";
	import { meetRows } from "#lib/meets/stays.ts";
	import { contactWith } from "#lib/meets/people.svelte.ts";
	import {
		goneNames,
		relationNames,
		verdictNames,
	} from "#lib/private-history/describe.ts";
	import {
		linkedTo,
		nameOfPerson,
	} from "#lib/private-history/face.svelte.ts";
	import { averageStars, type Meeting } from "#lib/private-history/model.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import { getNow } from "#lib/util/now.ts";
	import { factsOf } from "./facts";
	import Facts from "./Facts.svelte";
	import { openHim } from "./OpenHim.svelte";

	let { personId }: { personId: string } = $props();

	const person = $derived(privateHistory.personById(personId));
	const profileId = $derived(person?.profileId ?? null);
	const profile = $derived(linkedTo(profileId));
	const meetings = $derived(privateHistory.meetingsWith(personId));
	const rows = $derived(meetRows(meetings, staysWith(personId)));
	const average = $derived(averageStars(meetings));
	const match = $derived(
		matchFor(
			profileId === null
				? null
				: { profileId, metres: contactWith(profileId)?.metres ?? null },
		),
	);
	const about = $derived(
		[
			person?.verdict && t(verdictNames[person.verdict]),
			person?.relation && t(relationNames[person.relation]),
		]
			.filter(Boolean)
			.join(", "),
	);

	let editing = $state(false);
	let edited = $state.raw<Meeting | null>(null);
	function edit(meeting: Meeting | null) {
		edited = meeting;
		editing = true;
	}
</script>

{#if person !== null}
	<div class="flex flex-col gap-5">
		<div class="flex flex-col gap-5 @xl:flex-row @xl:items-center">
			<div class="flex min-w-0 flex-1 items-center gap-4">
				<PersonPicture {person} />
				<div class="flex min-w-0 flex-col gap-1.5">
					<h2 class="truncate text-xl font-semibold">
						<span translate="no"
							>{nameOfPerson(person) ||
								t("added.private.with.unnamed")}</span
						>{profile?.age == null
							? ""
							: `, ${formatInteger(profile.age)}`}
					</h2>
					{#if average !== null}
						<Stars stars={average} class="size-4" />
					{/if}
					{#if about !== "" || match !== null}
						<span
							class="flex items-center gap-2 text-sm text-muted-foreground"
						>
							{about}
							{#if match !== null}<MatchBadge {match} />{/if}
						</span>
					{/if}
				</div>
			</div>
			<div class="flex shrink-0 gap-2">
				<Button size="lg" class="flex-1" onclick={() => edit(null)}>
					<PlusIcon weight="bold" />
					{t("added.private.history.add")}
				</Button>
				{#if profileId !== null}
					<Button
						size="lg"
						variant="secondary"
						class="flex-1"
						onclick={() => openHim(profileId)}
					>
						<ChatIcon weight="bold" />
						{t("added.mymeets.open.button")}
					</Button>
				{/if}
			</div>
		</div>
		<div class="grid items-start gap-5 @xl:grid-cols-2">
			<Facts facts={factsOf({ profileId, person, now: getNow() })} />
			{#if rows.length > 0}
				<section
					class="flex flex-col gap-1"
					data-slot="private-meetings"
				>
					<h3 class="px-1 font-semibold">
						{t("added.private.people.meetings", {
							count: rows.length,
						})}
					</h3>
					<div
						class="flex flex-col divide-y divide-border rounded-3xl bg-card px-4"
					>
						{#each rows as row ((row.stay ?? row.meeting).id)}
							{#if row.stay !== null}
								<StayRow
									stay={row.stay}
									sessions={row.sessions}
								/>
							{:else}
								<MeetingRow
									meeting={row.meeting}
									{personId}
									onclick={() => edit(row.meeting)}
								/>
							{/if}
						{/each}
					</div>
				</section>
			{/if}
		</div>
		<PrivateAlbum {person} />
		<section class="flex flex-col gap-1" data-slot="dating-profiles">
			<div class="flex min-h-11 items-center justify-between px-1">
				<h3 class="font-semibold">{t("added.mymeets.dating.title")}</h3>
				{#if profileId === null}
					<Button
						variant="ghost"
						class="text-primary"
						href="/settings/link/{personId}"
					>
						{t("added.private.album.add")}
					</Button>
				{/if}
			</div>
			{#if profileId !== null}
				<a
					href="/profile/{profileId}"
					class="flex min-h-14 items-center gap-3 rounded-3xl bg-card px-4 font-medium"
				>
					<span class="flex-1" translate="no">Grindr</span>
					<span class="text-sm font-normal text-muted-foreground">
						{profile?.gone == null
							? t("added.mymeets.dating.linked")
							: t(goneNames[profile.gone])}
					</span>
					<CaretRightIcon class="size-4 text-muted-foreground" />
				</a>
			{/if}
		</section>
		<PersonFields {personId} />
	</div>
	<MeetingEditor
		startPeople={[personId]}
		meeting={edited}
		bind:open={editing}
	/>
{/if}
