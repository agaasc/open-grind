<script lang="ts">
	import StarIcon from "phosphor-svelte/lib/StarIcon";
	import { untrack } from "svelte";
	import { toast } from "svelte-sonner";

	import Field from "#lib/components/fields/Field.svelte";
	import MultilineField from "#lib/components/fields/MultilineField.svelte";
	import TextField from "#lib/components/fields/TextField.svelte";
	import ChoiceChips from "#lib/components/private-history/ChoiceChips.svelte";
	import DiscardChangesDialog from "#lib/components/shared/DiscardChangesDialog.svelte";
	import * as AlertDialog from "#lib/components/ui/alert-dialog/index.ts";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { Input } from "#lib/components/ui/input/index.ts";
	import * as ResponsiveDialog from "#lib/components/ui/responsive-dialog/index.ts";
	import { formatInteger } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import { protectionNames } from "#lib/private-history/describe.ts";
	import {
		MAX_STARS,
		type Meeting,
		protections,
	} from "#lib/private-history/model.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import { deepEqual } from "#lib/util/deep-equal.ts";
	import type { MeetingDraft } from "#lib/private-history/private-history-state.svelte.ts";
	import {
		fromLocalInput,
		toLocalInput,
	} from "#lib/private-history/local-time.ts";
	import PeoplePicker from "./PeoplePicker.svelte";
	import TagPicker from "./TagPicker.svelte";

	const MAX_ADDRESS = 200;
	const MAX_NOTE = 2000;

	let {
		startPeople = [],
		startAt = null,
		meeting,
		open = $bindable(),
	}: {
		/** Ids of the people a new meeting begins with. */
		startPeople?: string[];
		/** The day a new meeting begins with, or null for now. */
		startAt?: number | null;
		/** Null to add one. */
		meeting: Meeting | null;
		open: boolean;
	} = $props();

	function start(): MeetingDraft {
		if (meeting !== null) {
			const { at, people, unknownPeople, protection } = meeting;
			const { stars, did } = meeting;
			const { place, address, note } = meeting;
			return {
				...{ at, people, unknownPeople, protection, stars, did },
				...{ place, address, note },
			};
		}
		const { startProtection, startPlace } = privateHistory.settings;
		return {
			at: startAt ?? Math.floor(Date.now() / 60_000) * 60_000,
			people: startPeople,
			unknownPeople: 0,
			protection: startProtection,
			stars: 0,
			did: { me: [], him: [], both: [] },
			place: startPlace,
			address: "",
			note: "",
		};
	}

	let original = $state.raw(untrack(start));
	let draft = $state.raw(untrack(() => original));
	let saving = $state(false);
	let confirmingDiscard = $state(false);
	let confirmingDelete = $state(false);

	$effect(() => {
		if (!open) return;
		untrack(() => {
			original = start();
			draft = original;
		});
	});

	const dirty = $derived(!deepEqual(draft, original));
	const places = $derived(
		draft.place === "" ||
			privateHistory.settings.places.includes(draft.place)
			? privateHistory.settings.places
			: [...privateHistory.settings.places, draft.place],
	);
	const valid = $derived(
		draft.people.length + draft.unknownPeople > 0 &&
			draft.note.length <= MAX_NOTE &&
			draft.address.length <= MAX_ADDRESS,
	);

	const change = (part: Partial<MeetingDraft>) =>
		(draft = { ...draft, ...part });

	async function run(work: () => Promise<void>) {
		if (saving) return;
		saving = true;
		try {
			await work();
			open = false;
		} catch (error) {
			console.error(error);
			toast.error(t("added.private.errors.saveFailed"));
		} finally {
			saving = false;
		}
	}

	const save = () =>
		run(() =>
			privateHistory.saveMeeting({
				id: meeting?.id ?? null,
				draft: {
					...draft,
					address: draft.address.trim(),
					note: draft.note.trim(),
				},
			}),
		);

	const remove = () =>
		run(async () => {
			confirmingDelete = false;
			if (meeting !== null) await privateHistory.removeMeeting(meeting);
			toast.success(t("added.private.meeting.deleted"));
		});
</script>

<ResponsiveDialog.Root
	bind:open
	dismissible={!saving && !dirty}
	onDismissBlocked={() => {
		if (!saving && dirty) confirmingDiscard = true;
	}}
>
	{#snippet children()}
		<ResponsiveDialog.Content
			class="flex max-h-[92dvh] flex-col gap-4"
			dialogProps={{ showCloseButton: true }}
		>
			<ResponsiveDialog.Header drawerClass="p-0">
				<ResponsiveDialog.Title>
					{meeting === null
						? t("added.private.meeting.new")
						: t("added.private.meeting.edit")}
				</ResponsiveDialog.Title>
				<ResponsiveDialog.Description class="sr-only">
					{t("added.private.meeting.description")}
				</ResponsiveDialog.Description>
			</ResponsiveDialog.Header>
			<ResponsiveDialog.Body
				class="flex min-h-0 flex-col gap-5 overflow-y-auto pt-1 pb-2"
				drawerClass="px-4"
				dialogClass="-mx-1 px-1"
			>
				<section class="flex flex-col gap-2">
					<h3 class="px-1 text-sm font-medium">
						{t("added.private.protection.title")}
					</h3>
					<ChoiceChips
						label={t("added.private.protection.title")}
						options={protections.map((value) => ({
							value,
							name: t(protectionNames[value]),
						}))}
						selected={draft.protection === null
							? []
							: [draft.protection]}
						onToggle={(value) =>
							change({
								protection:
									draft.protection === value ? null : value,
							})}
					/>
				</section>
				<section class="flex flex-col gap-1">
					<h3 class="px-1 text-sm font-medium">
						{t("added.private.meeting.stars")}
					</h3>
					<div class="flex">
						{#each { length: MAX_STARS }, index (index)}
							{@const stars = index + 1}
							<Button
								variant="ghost"
								size="icon-lg"
								class="size-12"
								aria-pressed={draft.stars === stars}
								aria-label={t(
									"added.private.stars.a11y.rating",
									{ stars: formatInteger(stars) },
								)}
								onclick={() =>
									change({
										stars:
											draft.stars === stars ? 0 : stars,
									})}
							>
								<StarIcon
									weight={stars <= draft.stars
										? "fill"
										: "regular"}
									class={[
										"size-8",
										stars <= draft.stars
											? "text-primary"
											: "text-muted-foreground",
									]}
								/>
							</Button>
						{/each}
					</div>
				</section>
				<Field label={t("added.private.meeting.when")}>
					{#snippet control({ id })}
						<Input
							{id}
							type="datetime-local"
							class="appearance-none"
							bind:value={
								() => toLocalInput(draft.at),
								(text: string) => {
									const at = fromLocalInput(text);
									if (at !== null) change({ at });
								}
							}
						/>
					{/snippet}
				</Field>
				<PeoplePicker
					people={draft.people}
					unknownPeople={draft.unknownPeople}
					onChange={change}
				/>
				<TagPicker
					several={draft.people.length + draft.unknownPeople > 1}
					bind:did={() => draft.did, (did) => change({ did })}
				/>
				<section class="flex flex-col gap-2">
					<h3 class="px-1 text-sm font-medium">
						{t("added.private.meeting.where")}
					</h3>
					<ChoiceChips
						label={t("added.private.meeting.where")}
						options={places.map((place) => ({
							value: place,
							name: place,
						}))}
						selected={[draft.place]}
						onToggle={(place) =>
							change({
								place: draft.place === place ? "" : place,
							})}
					/>
				</section>
				<TextField
					label={t("added.private.meeting.address")}
					placeholder={t("added.private.meeting.addressPlaceholder")}
					maxLength={MAX_ADDRESS}
					bind:value={
						() => draft.address, (address) => change({ address })
					}
				/>
				<MultilineField
					label={t("added.private.meeting.note")}
					maxLength={MAX_NOTE}
					bind:value={() => draft.note, (note) => change({ note })}
				/>
			</ResponsiveDialog.Body>
			<ResponsiveDialog.Footer drawerClass="pt-0">
				<Button
					size="lg"
					disabled={!valid || (meeting !== null && !dirty)}
					aria-busy={saving}
					onclick={save}
				>
					{t("common.actions.save")}
				</Button>
				{#if meeting !== null}
					<Button
						size="lg"
						variant="destructive"
						onclick={() => (confirmingDelete = true)}
					>
						{t("added.private.meeting.delete")}
					</Button>
				{/if}
			</ResponsiveDialog.Footer>
		</ResponsiveDialog.Content>
	{/snippet}
</ResponsiveDialog.Root>
<DiscardChangesDialog
	bind:open={confirmingDiscard}
	ondiscard={() => (open = false)}
/>
<AlertDialog.Root bind:open={confirmingDelete}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>
				{t("added.private.meeting.deleteDialog.title")}
			</AlertDialog.Title>
			<AlertDialog.Description>
				{t("added.private.meeting.deleteDialog.description")}
			</AlertDialog.Description>
		</AlertDialog.Header>
		<AlertDialog.Footer>
			<AlertDialog.Cancel>{t("common.actions.cancel")}</AlertDialog.Cancel
			>
			<AlertDialog.Action variant="destructive" onclick={remove}>
				{t("common.actions.delete")}
			</AlertDialog.Action>
		</AlertDialog.Footer>
	</AlertDialog.Content>
</AlertDialog.Root>
