<script lang="ts">
	import { untrack } from "svelte";
	import { toast } from "svelte-sonner";

	import MultilineField from "#lib/components/fields/MultilineField.svelte";
	import TextField from "#lib/components/fields/TextField.svelte";
	import ChoiceChips from "#lib/components/private-history/ChoiceChips.svelte";
	import BodyDetails from "#lib/components/private-history/BodyDetails.svelte";
	import TastesSection from "#lib/components/private-history/TastesSection.svelte";
	import * as AlertDialog from "#lib/components/ui/alert-dialog/index.ts";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { giveDetails } from "#lib/details/details.svelte.ts";
	import { extra } from "#lib/extras/extras.svelte.ts";
	import { t } from "#lib/i18n/index.ts";
	import {
		noNames,
		relationNames,
		stepNames,
		verdictNames,
	} from "#lib/private-history/describe.ts";
	import {
		noSayers,
		relations,
		steps,
		verdicts,
	} from "#lib/private-history/model.ts";
	import {
		linkedTo,
		nameOfPerson,
	} from "#lib/private-history/face.svelte.ts";
	import { heirOf } from "#lib/mymeets/album.svelte.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import type { Noted } from "#lib/private-history/private-history-state.svelte.ts";
	import { goBack } from "#lib/util/history.ts";
	import { deepEqual } from "#lib/util/deep-equal.ts";
	import PersonPhone from "./PersonPhone.svelte";

	const MAX_NAME = 100;
	const MAX_LINE = 200;
	const MAX_NOTE = 2000;

	let { personId }: { personId: string } = $props();

	const person = $derived(privateHistory.personById(personId));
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
			if (person !== null)
				await privateHistory.removePerson(person, heirOf);
			goBack({ fallback: "/chat" });
		});
</script>

{#if person !== null}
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
