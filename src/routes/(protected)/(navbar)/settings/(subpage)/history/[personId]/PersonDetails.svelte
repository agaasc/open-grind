<script lang="ts">
	import { resolve } from "$app/paths";
	import CaretRightIcon from "phosphor-svelte/lib/CaretRightIcon";
	import { untrack } from "svelte";
	import { toast } from "svelte-sonner";

	import MultilineField from "#lib/components/fields/MultilineField.svelte";
	import TextField from "#lib/components/fields/TextField.svelte";
	import ChoiceChips from "#lib/components/private-history/ChoiceChips.svelte";
	import BodyDetails from "#lib/components/private-history/BodyDetails.svelte";
	import MeetingEditor from "#lib/components/private-history/MeetingEditor.svelte";
	import MeetingRow from "#lib/components/private-history/MeetingRow.svelte";
	import PrivateAlbum from "#lib/components/private-history/PrivateAlbum.svelte";
	import Stars from "#lib/components/private-history/Stars.svelte";
	import TastesSection from "#lib/components/private-history/TastesSection.svelte";
	import StatusIcon from "#lib/components/private-history/StatusIcon.svelte";
	import * as AlertDialog from "#lib/components/ui/alert-dialog/index.ts";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { giveDetails } from "#lib/details/details.svelte.ts";
	import { extra } from "#lib/extras/extras.svelte.ts";
	import { formatDate } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import {
		markNames,
		noNames,
		relationNames,
		stepNames,
		verdictNames,
	} from "#lib/private-history/describe.ts";
	import {
		averageStars,
		type Meeting,
		noSayers,
		relations,
		steps,
		verdicts,
	} from "#lib/private-history/model.ts";
	import {
		linkedTo,
		nameOfPerson,
	} from "#lib/private-history/face.svelte.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import type { Noted } from "#lib/private-history/private-history-state.svelte.ts";
	import { goBack } from "#lib/util/history.ts";
	import { deepEqual } from "#lib/util/deep-equal.ts";
	import LinkedProfile from "./LinkedProfile.svelte";
	import LinkProfile from "./LinkProfile.svelte";
	import WhoWasIt from "./WhoWasIt.svelte";
	import PersonPhone from "./PersonPhone.svelte";
	import PersonPicture from "./PersonPicture.svelte";

	const MAX_NAME = 100;
	const MAX_LINE = 200;
	const MAX_NOTE = 2000;

	let { personId }: { personId: string } = $props();

	const person = $derived(privateHistory.personById(personId));
	const meetings = $derived(privateHistory.meetingsWith(personId));
	const average = $derived(averageStars(meetings));
	const mark = $derived(
		person === null ? null : privateHistory.markOfPerson(person),
	);

	const read = () => ({
		name: nameOfPerson(person),
		phone: person?.phone ?? "",
		address: person?.address ?? "",
		note: person?.note ?? "",
	});
	/** As it was before he typed anything. */
	let before = $state.raw(untrack(read));
	let draft = $state(untrack(read));
	// What is known of him can arrive while the page is open.
	$effect(() => {
		const now = read();
		untrack(() => {
			for (const key of ["name", "phone", "address", "note"] as const)
				if (draft[key] === before[key]) draft[key] = now[key];
			before = now;
		});
	});
	let saving = $state(false);
	let editing = $state(false);
	let edited = $state.raw<Meeting | null>(null);
	let confirmingDelete = $state(false);

	const dirty = $derived(!deepEqual($state.snapshot(draft), before));
	const valid = $derived(
		draft.name.length <= MAX_NAME &&
			draft.phone.length <= MAX_LINE &&
			draft.address.length <= MAX_LINE &&
			draft.note.length <= MAX_NOTE &&
			// Without a profile there is nothing else to know him by.
			(draft.name.trim() !== "" || person?.profileId !== null),
	);

	async function run(work: () => Promise<void>) {
		if (saving) return;
		saving = true;
		try {
			await work();
		} catch (error) {
			console.error(error);
			toast.error(t("added.private.errors.saveFailed"));
		} finally {
			saving = false;
		}
	}

	const save = () =>
		run(async () => {
			const details = {
				name: draft.name.trim(),
				phone: draft.phone.trim(),
				address: draft.address.trim(),
				note: draft.note.trim(),
			};
			const renamed = details.name !== before.name;
			const profileId = person?.profileId ?? null;
			await privateHistory.updatePerson({
				id: personId,
				// Unless he typed it, it can be one of another place.
				details: {
					...details,
					name: renamed ? details.name : (person?.name ?? ""),
				},
			});
			// One name for him, so his profile and the chats take it too.
			if (renamed && profileId !== null && extra("details")) {
				const known = linkedTo(profileId);
				await giveDetails(
					{
						profileId,
						name: known?.name ?? null,
						photo: known?.photo ?? null,
					},
					{ displayName: details.name || null },
				);
			}
			before = read();
			draft = { ...before };
			toast.success(t("added.private.person.saved"));
		});

	const note = (details: Noted) =>
		run(() => privateHistory.updatePerson({ id: personId, details }));

	const remove = () =>
		run(async () => {
			confirmingDelete = false;
			if (person !== null) await privateHistory.removePerson(person);
			goBack({ fallback: "/chat" });
		});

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
			<Button
				variant="ghost"
				onclick={() => run(() => privateHistory.unlink(personId))}
			>
				{t("added.private.person.unlink")}
			</Button>
		{/if}
		<section
			class="flex flex-col gap-2 rounded-3xl border border-primary/30 bg-primary/8 p-4"
			data-slot="private-meetings"
		>
			<h3 class="font-semibold">
				{meetings.length > 0
					? t("added.private.people.meetings", {
							count: meetings.length,
						})
					: t("added.private.history.none")}
			</h3>
			{#each meetings as meeting (meeting.id)}
				<div class="border-t border-primary/20">
					<MeetingRow
						{meeting}
						{personId}
						onclick={() => edit(meeting)}
					/>
				</div>
			{/each}
			<Button size="lg" onclick={() => edit(null)}>
				{t("added.private.history.add")}
			</Button>
		</section>
		<PrivateAlbum {person} />
		<section class="flex flex-col gap-2">
			<h3 class="px-1 text-sm font-medium">
				{t("added.private.step.title")}
			</h3>
			<ChoiceChips
				label={t("added.private.step.title")}
				options={steps.map((value) => ({
					value,
					name: t(stepNames[value]),
				}))}
				selected={person.step === null ? [] : [person.step]}
				onToggle={(value) =>
					note({ step: person.step === value ? null : value })}
			/>
		</section>
		<section class="flex flex-col gap-2">
			<h3 class="px-1 text-sm font-medium">
				{t("added.private.verdict.title")}
			</h3>
			<ChoiceChips
				label={t("added.private.verdict.title")}
				options={verdicts.map((value) => ({
					value,
					name: t(verdictNames[value]),
				}))}
				selected={person.verdict === null ? [] : [person.verdict]}
				onToggle={(value) =>
					note({
						verdict: person.verdict === value ? null : value,
					})}
			/>
		</section>
		<section class="flex flex-col gap-2">
			<h3 class="px-1 text-sm font-medium">
				{t("added.private.no.title")}
			</h3>
			<ChoiceChips
				label={t("added.private.no.title")}
				options={noSayers.map((value) => ({
					value,
					name: t(noNames[value]),
				}))}
				selected={person.no === null ? [] : [person.no.by]}
				onToggle={(value) =>
					note({
						no: person.no?.by === value ? null : { by: value },
					})}
			/>
		</section>
		<section class="flex flex-col gap-2">
			<h3 class="px-1 text-sm font-medium">
				{t("added.private.relation.title")}
			</h3>
			<ChoiceChips
				label={t("added.private.relation.title")}
				options={relations.map((value) => ({
					value,
					name: t(relationNames[value]),
				}))}
				selected={person.relation === null ? [] : [person.relation]}
				onToggle={(value) =>
					note({
						relation: person.relation === value ? null : value,
					})}
			/>
		</section>
		<TastesSection
			name={person.name}
			tastes={person.tastes}
			onChange={(tastes) =>
				run(() =>
					privateHistory.updatePerson({
						id: personId,
						details: { tastes },
					}),
				)}
		/>
		<BodyDetails
			body={person.body}
			onChange={(body) =>
				run(() =>
					privateHistory.updatePerson({
						id: personId,
						details: { body },
					}),
				)}
		/>
		<TextField
			label={t("added.private.people.name")}
			maxLength={MAX_NAME}
			bind:value={draft.name}
		/>
		<PersonPhone
			{person}
			onsave={(phone) =>
				run(async () => {
					await privateHistory.updatePerson({
						id: personId,
						details: { phone },
					});
					draft.phone = phone;
				})}
		/>
		<TextField
			label={t("added.private.person.address")}
			maxLength={MAX_LINE}
			bind:value={draft.address}
		/>
		<MultilineField
			label={t("added.private.person.note")}
			maxLength={MAX_NOTE}
			bind:value={draft.note}
		/>
		<Button
			size="lg"
			disabled={!dirty || !valid}
			aria-busy={saving}
			onclick={save}
		>
			{t("common.actions.save")}
		</Button>
		<div class="flex flex-col gap-2">
			<Button
				variant="secondary"
				size="lg"
				onclick={() =>
					run(() =>
						privateHistory.updatePerson({
							id: personId,
							details: { archived: !person.archived },
						}),
					)}
			>
				{person.archived
					? t("added.private.person.unarchive")
					: t("added.private.person.archive")}
			</Button>
			<Button
				variant="destructive"
				size="lg"
				onclick={() => (confirmingDelete = true)}
			>
				{t("added.private.person.delete")}
			</Button>
		</div>
	</div>
	<MeetingEditor
		startPeople={[personId]}
		meeting={edited}
		bind:open={editing}
	/>
	<AlertDialog.Root bind:open={confirmingDelete}>
		<AlertDialog.Content>
			<AlertDialog.Header>
				<AlertDialog.Title>
					{t("added.private.person.deleteDialog.title")}
				</AlertDialog.Title>
				<AlertDialog.Description>
					{t("added.private.person.deleteDialog.description")}
				</AlertDialog.Description>
			</AlertDialog.Header>
			<AlertDialog.Footer>
				<AlertDialog.Cancel>
					{t("common.actions.cancel")}
				</AlertDialog.Cancel>
				<AlertDialog.Action variant="destructive" onclick={remove}>
					{t("common.actions.delete")}
				</AlertDialog.Action>
			</AlertDialog.Footer>
		</AlertDialog.Content>
	</AlertDialog.Root>
{/if}
