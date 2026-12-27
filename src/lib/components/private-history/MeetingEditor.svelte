<script lang="ts">
	import QuestionIcon from "phosphor-svelte/lib/QuestionIcon";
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
	import {
		protectionNames,
		typeNames,
	} from "#lib/private-history/describe.ts";
	import {
		MAX_STARS,
		type Meeting,
		type MeetingType,
		meetingTypes,
		protections,
	} from "#lib/private-history/model.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import { deepEqual } from "#lib/util/deep-equal.ts";
	import type {
		MeetingDraft,
		ProfileOfPerson,
	} from "#lib/private-history/private-history-state.svelte.ts";
	import {
		fromLocalInput,
		toLocalInput,
	} from "#lib/private-history/local-time.ts";
	import GrowingChips from "./GrowingChips.svelte";
	import WhoWasItList from "./WhoWasItList.svelte";
	import TypeIcon from "./TypeIcon.svelte";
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
			const { type, at, people, unknownPeople, protection } = meeting;
			const { stars, did } = meeting;
			const { place, address, note } = meeting;
			return {
				...{ type, at, people, unknownPeople, protection, stars, did },
				...{ place, address, note },
			};
		}
		const { startProtection, startPlace } = privateHistory.settings;
		return {
			type: "hookup",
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
			had = {};
			asking = false;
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

	const NOTHING = { me: [], him: [], both: [] };
	/** What each type had, so that trying another one loses nothing. */
	let had: Partial<
		Record<MeetingType, Pick<MeetingDraft, "protection" | "did" | "place">>
	> = {};
	function changeType(type: MeetingType) {
		if (type === draft.type) return;
		const { protection, did, place } = draft;
		had[draft.type] = { protection, did, place };
		const before = had[type];
		change({
			type,
			protection:
				before?.protection ??
				(type === "hookup"
					? privateHistory.settings.startProtection
					: null),
			did: before?.did ?? NOTHING,
			place:
				before?.place ??
				(type === "hookup" ? privateHistory.settings.startPlace : ""),
		});
	}
	const hasDetails = ({ type, protection, did }: MeetingDraft) =>
		type === "hookup" &&
		(protection !== null ||
			did.me.length + did.him.length + did.both.length > 0);
	/** Saved details that this would delete. */
	const losesDetails = $derived(
		meeting !== null && draft.type !== "hookup" && hasDetails(original),
	);
	let confirmingLoss = $state(false);

	const addTo = (key: "dateTags" | "hiPlaces", name: string) =>
		void privateHistory
			.updateSettings({
				[key]: [...privateHistory.settings[key], name],
			})
			.catch((error: unknown) => {
				console.error(error);
				toast.error(t("added.private.errors.saveFailed"));
			});

	let asking = $state(false);
	/** One of those he could not name turns out to be from a chat. */
	async function addKnown(profile: ProfileOfPerson) {
		asking = false;
		try {
			const id = await privateHistory.addProfile(profile);
			if (draft.people.includes(id)) return;
			change({
				people: [...draft.people, id],
				unknownPeople: Math.max(0, draft.unknownPeople - 1),
			});
		} catch (error) {
			console.error(error);
			toast.error(t("added.private.errors.saveFailed"));
		}
	}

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
				<div
					role="group"
					aria-label={t("added.private.type.title")}
					class="grid grid-cols-3 gap-2"
				>
					{#each meetingTypes as type (type)}
						<button
							type="button"
							aria-pressed={draft.type === type}
							onclick={() => changeType(type)}
							class={[
								"flex min-h-18 flex-col items-center justify-center gap-1.5 rounded-3xl border-2 text-sm font-semibold",
								draft.type === type
									? "border-primary bg-primary/15 text-primary"
									: "border-transparent bg-secondary",
							]}
						>
							<TypeIcon {type} class="size-6" />
							{t(typeNames[type])}
						</button>
					{/each}
				</div>
				{#if draft.type === "hookup"}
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
										draft.protection === value
											? null
											: value,
								})}
						/>
					</section>
				{/if}
				{#if draft.type !== "hi"}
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
												draft.stars === stars
													? 0
													: stars,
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
				{/if}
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
					onChange={(part) => {
						if (part.unknownPeople === 0) asking = false;
						change(part);
					}}
				/>
				{#if draft.unknownPeople > 0}
					{#if asking}
						<section
							aria-label={t("added.private.who.title")}
							class="flex flex-col gap-2 rounded-2xl border p-3"
						>
							<h3 class="text-sm font-medium">
								{t("added.private.who.title")}
							</h3>
							<WhoWasItList
								meetings={[draft.at]}
								present={draft.people}
								disabled={saving}
								onchoose={(profile) => void addKnown(profile)}
								onnone={() => (asking = false)}
							/>
						</section>
					{:else}
						<Button
							variant="secondary"
							onclick={() => (asking = true)}
						>
							<QuestionIcon weight="bold" />
							{t("added.private.who.title")}
						</Button>
					{/if}
				{/if}
				{#if draft.type === "hookup"}
					<TagPicker
						several={draft.people.length + draft.unknownPeople > 1}
						bind:did={() => draft.did, (did) => change({ did })}
					/>
				{:else if draft.type === "date"}
					<section class="flex flex-col gap-2">
						<h3 class="px-1 text-sm font-medium">
							{t("added.private.type.did")}
						</h3>
						<GrowingChips
							label={t("added.private.type.did")}
							names={privateHistory.settings.dateTags}
							selected={draft.did.both}
							onToggle={(tag) => {
								const { both } = draft.did;
								change({
									did: {
										...NOTHING,
										both: both.includes(tag)
											? both.filter((one) => one !== tag)
											: [...both, tag],
									},
								});
							}}
							onAdd={(tag) => addTo("dateTags", tag)}
						/>
					</section>
				{/if}
				<section class="flex flex-col gap-2">
					<h3 class="px-1 text-sm font-medium">
						{t("added.private.meeting.where")}
					</h3>
					{#if draft.type === "hi"}
						<GrowingChips
							label={t("added.private.meeting.where")}
							names={privateHistory.settings.hiPlaces}
							selected={draft.place === "" ? [] : [draft.place]}
							onToggle={(place) =>
								change({
									place: draft.place === place ? "" : place,
								})}
							onAdd={(place) => addTo("hiPlaces", place)}
						/>
					{:else}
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
					{/if}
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
				{#if draft.type !== "hookup"}
					<p class="px-1 text-sm text-muted-foreground">
						{t(
							draft.type === "date"
								? "added.private.type.dateNote"
								: "added.private.type.hiNote",
						)}
					</p>
				{/if}
			</ResponsiveDialog.Body>
			<ResponsiveDialog.Footer drawerClass="pt-0">
				<Button
					size="lg"
					disabled={!valid || (meeting !== null && !dirty)}
					aria-busy={saving}
					onclick={() =>
						losesDetails ? (confirmingLoss = true) : save()}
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
<AlertDialog.Root bind:open={confirmingLoss}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>
				{t("added.private.type.loss.title")}
			</AlertDialog.Title>
			<AlertDialog.Description>
				{t("added.private.type.loss.description")}
			</AlertDialog.Description>
		</AlertDialog.Header>
		<AlertDialog.Footer>
			<AlertDialog.Cancel>{t("common.actions.cancel")}</AlertDialog.Cancel
			>
			<AlertDialog.Action
				variant="destructive"
				onclick={() => {
					confirmingLoss = false;
					void save();
				}}
			>
				{t("added.private.type.loss.confirm")}
			</AlertDialog.Action>
		</AlertDialog.Footer>
	</AlertDialog.Content>
</AlertDialog.Root>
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
