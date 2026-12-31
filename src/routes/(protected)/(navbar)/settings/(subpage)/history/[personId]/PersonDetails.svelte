<script lang="ts">
	import { toast } from "svelte-sonner";

	import MeetingEditor from "#lib/components/private-history/MeetingEditor.svelte";
	import MeetingRow from "#lib/components/private-history/MeetingRow.svelte";
	import StayRow from "#lib/components/private-history/StayRow.svelte";
	import PrivateAlbum from "#lib/components/private-history/PrivateAlbum.svelte";
	import Stars from "#lib/components/private-history/Stars.svelte";
	import StatusIcon from "#lib/components/private-history/StatusIcon.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { formatDate } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import { meetRows } from "#lib/meets/stays.ts";
	import { staysWith } from "#lib/meets/stay.svelte.ts";
	import { markNames } from "#lib/private-history/describe.ts";
	import { averageStars, type Meeting } from "#lib/private-history/model.ts";
	import { nameOfPerson } from "#lib/private-history/face.svelte.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import LinkedProfile from "./LinkedProfile.svelte";
	import LinkProfile from "./LinkProfile.svelte";
	import WhoWasIt from "./WhoWasIt.svelte";
	import PersonFields from "./PersonFields.svelte";
	import PersonPicture from "./PersonPicture.svelte";

	let { personId }: { personId: string } = $props();

	const person = $derived(privateHistory.personById(personId));
	const meetings = $derived(privateHistory.meetingsWith(personId));
	const rows = $derived(meetRows(meetings, staysWith(personId)));
	const average = $derived(averageStars(meetings));
	const mark = $derived(
		person === null ? null : privateHistory.markOfPerson(person),
	);

	let busy = $state(false);
	let editing = $state(false);
	let edited = $state.raw<Meeting | null>(null);

	async function unlink() {
		if (busy) return;
		busy = true;
		try {
			await privateHistory.unlink(personId);
		} catch (error) {
			console.error(error);
			toast.error(t("added.private.errors.saveFailed"));
		} finally {
			busy = false;
		}
	}

	function edit(meeting: Meeting | null) {
		edited = meeting;
		editing = true;
	}
</script>

{#if person !== null}
	<div class="flex flex-col gap-5">
		<div class="flex items-center gap-4">
			<PersonPicture {person} />
			<div class="flex min-w-0 flex-col gap-1">
				<h2 class="truncate text-xl font-semibold" translate="no">
					{nameOfPerson(person) || t("added.private.with.unnamed")}
				</h2>
				{#if mark !== null}
					<span class="flex items-center gap-1.5 text-sm">
						<StatusIcon status={mark} named={false} />
						{t(markNames[mark])}
					</span>
				{/if}
				{#if average !== null}
					<Stars stars={average} class="size-4" />
				{/if}
				<span class="text-sm text-muted-foreground">
					{t("added.private.person.added", {
						date: formatDate({
							date: person.createdAt,
							preset: "monthDayYear",
						}),
					})}
				</span>
			</div>
		</div>
		{#if person.profileId === null}
			<section
				data-slot="no-linked-profile"
				class="flex flex-col gap-3 rounded-3xl border border-dashed border-muted-foreground/50 p-4"
			>
				<h3 class="font-semibold">
					{t("added.private.people.notLinked")}
				</h3>
				<p class="text-sm text-muted-foreground">
					{t("added.private.person.profile.noneNote")}
				</p>
				<div class="flex gap-2.5">
					<LinkProfile {personId} />
					<WhoWasIt {personId} {meetings} />
				</div>
			</section>
		{:else}
			<LinkedProfile profileId={person.profileId} />
			<Button variant="ghost" onclick={unlink}>
				{t("added.private.person.unlink")}
			</Button>
		{/if}
		<section
			class="flex flex-col gap-2 rounded-3xl border border-primary/30 bg-primary/8 p-4"
			data-slot="private-meetings"
		>
			<h3 class="font-semibold">
				{rows.length > 0
					? t("added.private.people.meetings", {
							count: rows.length,
						})
					: t("added.private.history.none")}
			</h3>
			{#each rows as row ((row.stay ?? row.meeting).id)}
				<div class="border-t border-primary/20">
					{#if row.stay !== null}
						<StayRow stay={row.stay} sessions={row.sessions} />
					{:else}
						<MeetingRow
							meeting={row.meeting}
							{personId}
							onclick={() => edit(row.meeting)}
						/>
					{/if}
				</div>
			{/each}
			<Button size="lg" onclick={() => edit(null)}>
				{t("added.private.history.add")}
			</Button>
		</section>
		<PrivateAlbum {person} />
		<PersonFields {personId} />
	</div>
	<MeetingEditor
		startPeople={[personId]}
		meeting={edited}
		bind:open={editing}
	/>
{/if}
