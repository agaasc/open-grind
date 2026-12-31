<script lang="ts">
	import CaretDownIcon from "phosphor-svelte/lib/CaretDownIcon";
	import QuestionIcon from "phosphor-svelte/lib/QuestionIcon";
	import ImagesIcon from "phosphor-svelte/lib/ImagesIcon";
	import { untrack } from "svelte";
	import { toast } from "svelte-sonner";

	import Field from "#lib/components/fields/Field.svelte";
	import MultilineField from "#lib/components/fields/MultilineField.svelte";
	import TextField from "#lib/components/fields/TextField.svelte";
	import AddPictures from "#lib/components/private-history/AddPictures.svelte";
	import ChoiceChips from "#lib/components/private-history/ChoiceChips.svelte";
	import DiscardChangesDialog from "#lib/components/shared/DiscardChangesDialog.svelte";
	import * as AlertDialog from "#lib/components/ui/alert-dialog/index.ts";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { Input } from "#lib/components/ui/input/index.ts";
	import * as ResponsiveDialog from "#lib/components/ui/responsive-dialog/index.ts";
	import { formatInteger } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import { planNames } from "#lib/meets/plan-text.svelte.ts";
	import type { Stay } from "#lib/meets/stays.ts";
	import {
		kindNames,
		protectionNames,
		verdictNames,
	} from "#lib/private-history/describe.ts";
	import {
		isMeet,
		type Person,
		type Meeting,
		type MeetingKind,
		protections,
		type Verdict,
		verdicts,
	} from "#lib/private-history/model.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import {
		loadTags,
		tagNames,
	} from "#lib/chat-details/chat-details.svelte.ts";
	import { extra } from "#lib/extras/extras.svelte.ts";
	import { learnedFrom } from "#lib/meets/fill.ts";
	import { fillOffer } from "#lib/meets/fill-offer.svelte.ts";
	import { knownProfile } from "#lib/meets/known.svelte.ts";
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
	import StarPicker from "./StarPicker.svelte";
	import WhoWasItList from "./WhoWasItList.svelte";
	import PeoplePicker from "./PeoplePicker.svelte";
	import DidPicker from "./DidPicker.svelte";

	const MAX_ADDRESS = 200;
	const MAX_NOTE = 2000;
	const ORDER = ["none", "condom", "notNeeded"];

	let {
		startPeople = [],
		startAt = null,
		meeting,
		start: begun = null,
		onsaved,
		stay = null,
		open = $bindable(),
	}: {
		/** Ids of the people a new meeting begins with. */
		startPeople?: string[];
		/** The day a new meeting begins with, or null for now. */
		startAt?: number | null;
		/** Null to add one. */
		meeting: Meeting | null;
		/** What the plan for it said already. */
		start?: Partial<MeetingDraft> | null;
		onsaved?: () => unknown;
		/** One time of several days with him, for which little is asked. */
		stay?: Stay | null;
		open: boolean;
	} = $props();

	function start(): MeetingDraft {
		if (meeting !== null) {
			const { what, at, people, unknownPeople, protection } = meeting;
			const { stars, did } = meeting;
			const { place, address, note } = meeting;
			return {
				...{ what, at, people, unknownPeople, protection, stars, did },
				...{ place, address, note },
			};
		}
		const { startProtection, startPlace } = privateHistory.settings;
		return {
			what: ["sex"],
			at: startAt ?? Math.floor(Date.now() / 60_000) * 60_000,
			people: startPeople,
			unknownPeople: 0,
			protection: startProtection,
			stars: 0,
			did: [],
			place: startPlace,
			address: "",
			note: "",
			...begun,
		};
	}

	const HOUR = 60 * 60_000;
	/** What he most likely wants to say, without a wheel to turn. */
	const TIMES = ["now", "hourAgo", "lastNight"] as const;
	type Time = (typeof TIMES)[number];
	let time = $state<Time | null>(null);
	function chooseTime(next: Time) {
		time = next;
		const now = new Date();
		if (next === "hourAgo") now.setTime(now.getTime() - HOUR);
		if (next === "lastNight") {
			now.setDate(now.getDate() - 1);
			now.setHours(23, 0);
		}
		change({ at: now.setSeconds(0, 0) });
	}
	const title = $derived.by(() => {
		if (meeting !== null) return t("added.private.meeting.edit");
		if (stay === null) return t("added.private.meeting.new");
		return t(
			draft.what.includes("sex")
				? "added.meets.stay.sexWith"
				: "added.meets.stay.dateWith",
			{ name: planNames(draft) },
		);
	});
	let photosFor = $state<string | null>(null);
	let addingPhotos = $state(false);

	let original = $state.raw(untrack(start));
	let draft = $state.raw(untrack(() => original));
	/** Undefined until he chose something here. */
	let verdict = $state<Verdict | null | undefined>(undefined);
	let saving = $state(false);
	let confirmingDiscard = $state(false);
	let confirmingDelete = $state(false);

	$effect(() => {
		if (!open) return;
		untrack(() => {
			verdict = undefined;
			void loadTags();
			asking = false;
			original = start();
			time =
				meeting === null && Math.abs(original.at - Date.now()) < 120_000
					? "now"
					: null;
			draft = original;
		});
	});

	const dirty = $derived(
		!deepEqual(draft, original) || verdict !== undefined,
	);
	const valid = $derived(
		draft.people.length + draft.unknownPeople > 0 &&
			draft.note.length <= MAX_NOTE &&
			draft.address.length <= MAX_ADDRESS,
	);

	/** One of a hi and a meet, which can be a date, sex or both. */
	function toggleWhat(kind: MeetingKind) {
		if (kind === "hi") return change({ what: ["hi"] });
		const { what } = draft;
		const others = what.filter((one) => one !== kind && one !== "hi");
		if (!what.includes(kind)) change({ what: [...others, kind] });
		else if (others.length > 0) change({ what: others });
	}
	const kinds = $derived<MeetingKind[]>(
		original.what.includes("hi") ? ["date", "sex", "hi"] : ["date", "sex"],
	);
	/** "Not needed" is no longer asked, only shown where it was said. */
	const shownProtections = $derived(
		protections
			.filter((one) => one !== "notNeeded" || original.protection === one)
			.toSorted((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)),
	);

	/** Only with one person it is clear whom the verdict is about. */
	const only = $derived(
		draft.people.length === 1
			? privateHistory.personById(draft.people[0]!)
			: null,
	);
	const shownVerdict = $derived(
		verdict === undefined ? (only?.verdict ?? null) : verdict,
	);

	const addTo = (key: "places" | "hiPlaces", name: string) =>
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

	const save = ({ photos = false } = {}) =>
		run(async () => {
			const id = await privateHistory.saveMeeting({
				id: meeting?.id ?? null,
				draft: {
					...draft,
					address: draft.address.trim(),
					note: draft.note.trim(),
				},
			});
			if (verdict !== undefined && only !== null && isMeet(draft))
				await privateHistory.updatePerson({
					id: only.id,
					details: { verdict },
				});
			offerToFill(only);
			await onsaved?.();
			if (photos) {
				photosFor = id;
				addingPhotos = true;
			}
		});

	/** What the meet told about him, where nobody noted it yet. */
	function offerToFill(only: Person | null) {
		if (meeting !== null || only === null || !isMeet(draft)) return;
		if (only.profileId === null) return;
		const learned = learnedFrom({
			meeting: draft,
			profile: knownProfile(only.profileId),
			tastes: only.tastes,
			tagKeys: extra("details") ? [...tagNames().keys()] : [],
			ownTags: privateHistory.settings.tastes,
		}).filter(({ key }) => key === "tastes" || extra("details"));
		if (learned.length > 0) fillOffer.current = { person: only, learned };
	}

	const remove = () =>
		run(async () => {
			confirmingDelete = false;
			if (meeting !== null) await privateHistory.removeMeeting(meeting);
			toast.success(t("added.private.meeting.deleted"));
		});
</script>

{#snippet kindOf()}
	<section class="flex flex-col gap-2">
		<h3 class="px-1 text-sm font-medium">
			{t("added.private.type.title")}
		</h3>
		<ChoiceChips
			label={t("added.private.type.title")}
			options={kinds.map((kind) => ({
				value: kind,
				name: t(kindNames[kind]),
			}))}
			selected={draft.what}
			onToggle={toggleWhat}
		/>
	</section>
{/snippet}
{#snippet whenOf()}
	{#if stay !== null && meeting === null}
		<ChoiceChips
			label={t("added.private.meeting.when")}
			options={TIMES.map((value) => ({
				value,
				name: t(`added.meets.stay.${value}`),
			}))}
			selected={time === null ? [] : [time]}
			onToggle={chooseTime}
		/>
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
						if (at === null) return;
						time = null;
						change({ at });
					}
				}
			/>
		{/snippet}
	</Field>
{/snippet}
{#snippet others()}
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
			<Button variant="secondary" onclick={() => (asking = true)}>
				<QuestionIcon weight="bold" />
				{t("added.private.who.title")}
			</Button>
		{/if}
	{/if}
	<section class="flex flex-col gap-2">
		<h3 class="px-1 text-sm font-medium">
			{t("added.private.meeting.where")}
		</h3>
		<GrowingChips
			label={t("added.private.meeting.where")}
			names={isMeet(draft)
				? privateHistory.settings.places
				: privateHistory.settings.hiPlaces}
			selected={draft.place === "" ? [] : [draft.place]}
			onToggle={(place) =>
				change({
					place: draft.place === place ? "" : place,
				})}
			onAdd={(place) =>
				addTo(isMeet(draft) ? "places" : "hiPlaces", place)}
		/>
	</section>
	<TextField
		label={t("added.private.meeting.address")}
		placeholder={t("added.private.meeting.addressPlaceholder")}
		maxLength={MAX_ADDRESS}
		bind:value={() => draft.address, (address) => change({ address })}
	/>
	<MultilineField
		label={t("added.private.meeting.note")}
		maxLength={MAX_NOTE}
		bind:value={() => draft.note, (note) => change({ note })}
	/>
{/snippet}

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
					{title}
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
				{#if isMeet(draft)}
					<StarPicker
						bind:stars={
							() => draft.stars, (stars) => change({ stars })
						}
					/>
					{#if draft.what.includes("sex")}
						<div
							role="group"
							aria-label={t("added.private.protection.title")}
							class="flex gap-2"
						>
							{#each shownProtections as value (value)}
								<Button
									size="lg"
									class="h-13 flex-1"
									variant={draft.protection === value
										? "default"
										: "secondary"}
									aria-pressed={draft.protection === value}
									onclick={() =>
										change({
											protection:
												draft.protection === value
													? null
													: value,
										})}
								>
									{t(protectionNames[value])}
								</Button>
							{/each}
						</div>
					{/if}
				{/if}
				{#if stay === null}{@render kindOf()}{:else}{@render whenOf()}{/if}
				{#if isMeet(draft)}
					<details
						open={stay !== null}
						class="group flex flex-col rounded-2xl bg-card"
					>
						<summary
							class="flex min-h-13 cursor-pointer items-center gap-2 px-4 font-medium"
						>
							<span class="flex-1">
								{t("added.private.type.did")}
							</span>
							{#if draft.did.length > 0}
								<span class="text-primary">
									{formatInteger(draft.did.length)}
								</span>
							{/if}
							<CaretDownIcon
								weight="bold"
								class="size-4 group-open:rotate-180"
							/>
						</summary>
						<div class="flex flex-col gap-4 px-4 pb-4">
							<DidPicker
								what={draft.what}
								bind:did={
									() => draft.did, (did) => change({ did })
								}
							/>
						</div>
					</details>
					{#if only !== null && stay === null}
						<section class="flex flex-col gap-2">
							<h3 class="px-1 text-sm font-medium">
								{t("added.private.verdict.ask")}
							</h3>
							<ChoiceChips
								label={t("added.private.verdict.ask")}
								options={verdicts.map((value) => ({
									value,
									name: t(verdictNames[value]),
								}))}
								selected={shownVerdict === null
									? []
									: [shownVerdict]}
								onToggle={(value) =>
									(verdict =
										shownVerdict === value ? null : value)}
							/>
						</section>
					{/if}
				{/if}
				{#if stay === null}
					{@render whenOf()}
					{@render others()}
				{:else}
					<details class="group flex flex-col rounded-2xl bg-card">
						<summary
							class="flex min-h-13 cursor-pointer items-center gap-2 px-4 font-medium"
						>
							<span class="flex-1">
								{t("added.meets.stay.more")}
							</span>
							<CaretDownIcon
								weight="bold"
								class="size-4 group-open:rotate-180"
							/>
						</summary>
						<div class="flex flex-col gap-5 px-4 pb-4">
							{@render kindOf()}
							{@render others()}
						</div>
					</details>
				{/if}
			</ResponsiveDialog.Body>
			<ResponsiveDialog.Footer drawerClass="pt-0">
				<Button
					size="lg"
					disabled={!valid || (meeting !== null && !dirty)}
					aria-busy={saving}
					onclick={() => void save()}
				>
					{t("common.actions.save")}
				</Button>
				{#if isMeet(draft)}
					<Button
						size="lg"
						variant="secondary"
						disabled={!valid || saving}
						onclick={() => void save({ photos: true })}
					>
						<ImagesIcon weight="bold" />
						{t("added.meets.stay.photos")}
					</Button>
				{/if}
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
{#if photosFor !== null}
	<AddPictures meetingId={photosFor} bind:open={addingPhotos} />
{/if}
