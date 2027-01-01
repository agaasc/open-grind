<script lang="ts">
	import PlusIcon from "phosphor-svelte/lib/PlusIcon";
	import WarningIcon from "phosphor-svelte/lib/WarningIcon";
	import { untrack } from "svelte";
	import { toast } from "svelte-sonner";

	import {
		loadTags,
		tagNames,
	} from "#lib/chat-details/chat-details.svelte.ts";
	import Field from "#lib/components/fields/Field.svelte";
	import PlanAssistant from "#lib/components/health/bottoming/PlanAssistant.svelte";
	import PlanHealth from "#lib/components/health/PlanHealth.svelte";
	import MultilineField from "#lib/components/fields/MultilineField.svelte";
	import TextField from "#lib/components/fields/TextField.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { Input } from "#lib/components/ui/input/index.ts";
	import * as ResponsiveDialog from "#lib/components/ui/responsive-dialog/index.ts";
	import SwitchField from "#lib/components/ui/switch-field/SwitchField.svelte";
	import { PREP_OF } from "#lib/health/bottoming.ts";
	import {
		assistant,
		assistantOn,
		assistantThere,
		changePrep,
		newPrep,
		prepById,
		healthItems,
		healthOn,
		medicineFor,
		saveHealth,
	} from "#lib/health/health.svelte.ts";
	import { t } from "#lib/i18n/index.ts";
	import { HIS_PLACE, meaningOf } from "#lib/private-history/words.ts";
	import { agreedWith } from "#lib/meets/match.svelte.ts";
	import { planNames, planWhen } from "#lib/meets/plan-text.svelte.ts";
	import {
		atMinutes,
		choiceOf,
		meetOf,
		minutesOf,
		tooClose,
		whenFor,
		type WhenChoice,
	} from "#lib/meets/plans.ts";
	import { endAfter, startStay } from "#lib/meets/stays.ts";
	import { dayStart } from "#lib/private-history/calendar.ts";
	import {
		fromLocalInput,
		toLocalInput,
	} from "#lib/private-history/local-time.ts";
	import { allowReminders } from "#lib/meets/reminders.svelte.ts";
	import {
		remindNames,
		remindTimeNames,
	} from "#lib/private-history/describe.ts";
	import { type Plan, remindTimes } from "#lib/private-history/model.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import type { PlanDraft } from "#lib/private-history/private-history-state.svelte.ts";
	import { fold } from "#lib/search/match.ts";
	import ChoiceChips from "./ChoiceChips.svelte";
	import GrowingChips from "./GrowingChips.svelte";
	import PeoplePicker from "./PeoplePicker.svelte";

	const DAY = 24 * 60 * 60_000;
	const MAX_ADDRESS = 200;
	const MAX_NOTE = 2000;
	const MAX_TEXT = 60;
	const CHOICES = ["now", "tonight", "tomorrow", "weekend", "day"] as const;
	const MOST_FOUND = 24;

	let {
		startPeople = [],
		start = null,
		plan,
		open = $bindable(),
	}: {
		startPeople?: string[];
		/** What a chat already said about it. */
		start?: Partial<PlanDraft> | null;
		/** Null to add one. */
		plan: Plan | null;
		open: boolean;
	} = $props();

	function begin(): PlanDraft {
		if (plan !== null) {
			const { kind, v, id, createdAt, updatedAt, ...draft } = plan;
			void [kind, v, id, createdAt, updatedAt];
			return draft;
		}
		return {
			...{ people: startPeople, unknownPeople: 0 },
			...{ at: null, time: "open", place: "", address: "" },
			agreed: agreedWith(startPeople),
			...{ note: "", remind: true, remindBefore: null },
			...{ remindText: null, outcome: null },
			...{ until: null, askToLog: true, stars: 0 },
			...{ role: null, assist: false },
			...start,
		};
	}
	let draft = $state.raw<PlanDraft>(untrack(begin));
	/** What he may choose from, chosen or not. */
	let offered = $state.raw<string[]>([]);
	let choice = $state<WhenChoice | "stay" | null>(null);
	let adding = $state(false);
	let query = $state("");
	let ownReminder = $state(false);
	let saving = $state(false);
	/** Undefined as long as he chose nothing, then it goes by the plan. */
	let prep = $state<string | null | undefined>(undefined);
	let helper = $state<string | null>(null);
	/** Steps of the bottoming assistant that he leaves out this time. */
	let stepsOff = $state.raw<string[]>([]);
	const isBare = $derived(meetOf(draft).protection === "none");
	const wantedPrep = $derived(
		prep === undefined
			? isBare
				? (medicineFor("prepOnDemand")?.id ?? null)
				: null
			: prep,
	);

	$effect(() => {
		if (!open) return;
		untrack(() => {
			draft = begin();
			offered = draft.agreed;
			choice =
				draft.until !== null ? "stay" : choiceOf(draft, Date.now());
			adding = false;
			query = "";
			ownReminder =
				draft.remindBefore !== null || draft.remindText !== null;
			void loadTags();
			const known = healthItems("planned").find(
				({ id }) => id === plan?.id,
			);
			prep = known?.prep;
			helper = known?.helper ?? null;
			stepsOff = (plan && prepById(`${PREP_OF}${plan.id}`)?.off) ?? [];
		});
	});

	const change = (part: Partial<PlanDraft>) =>
		(draft = { ...draft, ...part });
	const minutes = $derived(
		draft.time === "time" && draft.at !== null ? minutesOf(draft.at) : null,
	);

	function chooseWhen(next: WhenChoice | "stay") {
		if (choice === next) {
			choice = null;
			change({ at: null, time: "open", until: null });
			return;
		}
		const kept = choice === "now" || choice === "stay" ? null : minutes;
		choice = next;
		change({ until: null });
		if (next === "stay") {
			change({ time: "time", ...startStay(draft.at, Date.now()) });
			return;
		}
		change(whenFor(next, { now: Date.now(), minutes: kept }));
	}
	/** The end moves along, so that it stays as long as it was. */
	function setStart(text: string) {
		const at = fromLocalInput(text);
		if (at === null || draft.at === null || draft.until === null) return;
		const until = new Date(draft.until);
		until.setDate(
			until.getDate() +
				Math.round((dayStart(at) - dayStart(draft.at)) / DAY),
		);
		change({
			at,
			until: until.getTime() > at ? until.getTime() : endAfter(at, 1),
		});
	}
	function setEnd(text: string) {
		const until = fromLocalInput(text);
		if (until !== null) change({ until });
	}
	const valid = $derived(
		draft.until === null || (draft.at !== null && draft.until > draft.at),
	);

	const two = (value: number) => String(value).padStart(2, "0");
	const dayText = $derived.by(() => {
		if (draft.at === null) return "";
		const date = new Date(draft.at);
		return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
	});
	function setDay(text: string) {
		const [year, month, day] = text.split("-").map(Number);
		if (!year || !month || !day) return;
		change(
			whenFor("day", {
				...{ now: Date.now(), minutes },
				day: new Date(year, month - 1, day).getTime(),
			}),
		);
	}
	const timeText = $derived(
		minutes === null
			? ""
			: `${two(Math.floor(minutes / 60))}:${two(minutes % 60)}`,
	);
	function setTime(text: string) {
		const [hour, minute] = text.split(":").map(Number);
		const day = draft.at ?? Date.now();
		if (hour === undefined || minute === undefined || text === "") {
			if (choice !== null && choice !== "now" && choice !== "stay")
				change(
					whenFor(choice, {
						...{ now: Date.now(), minutes: null, day },
					}),
				);
			return;
		}
		choice ??= "tonight";
		change({ at: atMinutes(day, hour * 60 + minute), time: "time" });
	}

	const settings = $derived(privateHistory.settings);
	const close = $derived(
		tooClose({
			...{ plans: privateHistory.plans, id: plan?.id ?? null },
			...{ at: draft.at, time: draft.time },
		}),
	);

	/** Every tag there is, to add what he said nothing of. */
	const found = $derived.by(() => {
		if (!adding) return [];
		const needle = fold(query.trim());
		const names = [
			...settings.tagGroups.flatMap(({ tags }) => tags),
			...settings.tastes,
			...tagNames().values(),
		];
		const texts = tagNames();
		const seen = new Set(offered.map((name) => meaningOf(name, texts)));
		return names
			.filter((name) => {
				const meaning = meaningOf(name, texts);
				if (seen.has(meaning) || !fold(name).includes(needle))
					return false;
				seen.add(meaning);
				return true;
			})
			.slice(0, MOST_FOUND);
	});
	const toggle = (tag: string) =>
		change({
			agreed: draft.agreed.includes(tag)
				? draft.agreed.filter((one) => one !== tag)
				: [...draft.agreed, tag],
		});
	function addTag(tag: string) {
		offered = [...offered, tag];
		if (!draft.agreed.includes(tag)) toggle(tag);
		query = "";
	}

	function choosePlace(place: string) {
		const next = draft.place === place ? "" : place;
		const [only] = draft.people;
		const his =
			next === HIS_PLACE && draft.people.length === 1 && only
				? (privateHistory.personById(only)?.address ?? "")
				: "";
		change({ place: next, address: draft.address || his });
	}

	const before = $derived(draft.remindBefore ?? settings.remindBefore);
	const canRemind = $derived(settings.remind && draft.time !== "open");

	async function save() {
		if (saving) return;
		saving = true;
		try {
			const id = await privateHistory.savePlan({
				id: plan?.id ?? null,
				draft: {
					...draft,
					address: draft.address.trim(),
					note: draft.note.trim(),
					remindBefore: ownReminder ? draft.remindBefore : null,
					remindText: ownReminder
						? draft.remindText?.trim() || null
						: null,
					// He stays on after all.
					...(draft.until !== null &&
						draft.until > Date.now() &&
						draft.outcome === "met" && { outcome: null }),
				},
			});
			if (healthOn() && draft.time === "time" && draft.at !== null)
				await saveHealth(
					{
						...{ kind: "planned", at: draft.at, helper },
						// That he arrives is not sex yet.
						bareback: isBare && draft.until === null,
						prep: wantedPrep,
					},
					id,
				);
			if (assistantOn() && draft.assist && draft.at !== null) {
				const ready = prepById(`${PREP_OF}${id}`);
				if (ready === null || ready.at !== draft.at)
					await saveHealth(
						newPrep({ at: draft.at, plan: id, off: stepsOff }),
						`${PREP_OF}${id}`,
					);
				else await changePrep(ready, { off: stepsOff });
			}
			open = false;
			if (draft.remind && canRemind) void allowReminders();
		} catch (error) {
			console.error(error);
			toast.error(t("added.private.errors.saveFailed"));
		} finally {
			saving = false;
		}
	}
</script>

<ResponsiveDialog.Root bind:open dismissible={!saving}>
	{#snippet children()}
		<ResponsiveDialog.Content
			class="flex max-h-[92dvh] flex-col gap-4"
			dialogProps={{ showCloseButton: true }}
		>
			<ResponsiveDialog.Header drawerClass="p-0">
				<ResponsiveDialog.Title>
					{t(
						plan === null
							? "added.meets.plan.title"
							: "added.meets.plan.change",
					)}
				</ResponsiveDialog.Title>
			</ResponsiveDialog.Header>
			<ResponsiveDialog.Body
				class="flex min-h-0 flex-col gap-5 overflow-y-auto pt-1 pb-2"
				drawerClass="px-4"
				dialogClass="-mx-1 px-1"
			>
				<PeoplePicker
					people={draft.people}
					unknownPeople={draft.unknownPeople}
					onChange={change}
				/>
				<section class="flex flex-col gap-2">
					<h3 class="px-1 text-sm font-medium">
						{t("added.private.meeting.when")}
					</h3>
					<ChoiceChips
						label={t("added.private.meeting.when")}
						options={[
							...CHOICES.map((value) => ({
								value,
								name: t(`added.meets.plan.when.${value}`),
							})),
							{
								value: "stay" as const,
								name: t("added.meets.stay.choice"),
							},
						]}
						selected={choice === null ? [] : [choice]}
						onToggle={chooseWhen}
					/>
					{#if choice === "day"}
						<Input
							type="date"
							class="appearance-none"
							aria-label={t("added.meets.plan.when.day")}
							bind:value={() => dayText, setDay}
						/>
					{/if}
					{#if draft.until !== null}
						{#each [["from", draft.at, setStart], ["end", draft.until, setEnd]] as const as [name, at, set] (name)}
							<Field label={t(`added.meets.stay.${name}`)}>
								{#snippet control({ id })}
									<Input
										{id}
										type="datetime-local"
										class="appearance-none"
										bind:value={
											() =>
												at === null
													? ""
													: toLocalInput(at),
											set
										}
									/>
								{/snippet}
							</Field>
						{/each}
					{:else}
						<Field label={t("added.meets.plan.time")}>
							{#snippet control({ id })}
								<Input
									{id}
									type="time"
									class="appearance-none"
									bind:value={() => timeText, setTime}
								/>
							{/snippet}
						</Field>
					{/if}
					{#if close !== null}
						<p
							class="flex items-center gap-2 px-1 text-sm text-orange-300"
							role="status"
						>
							<WarningIcon
								weight="fill"
								class="size-5 shrink-0"
							/>
							{planNames(close)}, {planWhen(close)}
						</p>
					{/if}
				</section>
				<section class="flex flex-col gap-2">
					<h3 class="px-1 text-sm font-medium">
						{t("added.private.meeting.where")}
					</h3>
					<GrowingChips
						label={t("added.private.meeting.where")}
						names={settings.places}
						selected={draft.place === "" ? [] : [draft.place]}
						onToggle={choosePlace}
						onAdd={(place) =>
							void privateHistory
								.updateSettings({
									places: [...settings.places, place],
								})
								.catch((error: unknown) =>
									console.error(error),
								)}
					/>
				</section>
				<TextField
					label={t("added.private.person.address")}
					maxLength={MAX_ADDRESS}
					bind:value={
						() => draft.address, (address) => change({ address })
					}
				/>
				<section class="flex flex-col gap-2">
					<h3 class="px-1 text-sm font-medium">
						{t("added.meets.plan.agreed")}
					</h3>
					{#if offered.length > 0}
						<ChoiceChips
							label={t("added.meets.plan.agreed")}
							options={offered.map((value) => ({
								value,
								name: value,
							}))}
							selected={draft.agreed}
							onToggle={toggle}
						/>
					{/if}
					{#if adding}
						<Input
							type="search"
							bind:value={query}
							aria-label={t("common.tags.searchPlaceholder")}
							placeholder={t("common.tags.searchPlaceholder")}
							autocomplete="off"
						/>
						<ChoiceChips
							label={t("common.tags.searchPlaceholder")}
							options={found.map((value) => ({
								value,
								name: value,
							}))}
							selected={[]}
							onToggle={addTag}
						/>
					{:else}
						<Button
							variant="ghost"
							class="self-start"
							onclick={() => (adding = true)}
						>
							<PlusIcon weight="bold" />
							{t("added.private.type.add")}
						</Button>
					{/if}
				</section>
				{#if assistantThere()}
					<PlanAssistant
						at={draft.time === "time" ? draft.at : null}
						role={draft.role}
						assist={draft.assist}
						off={stepsOff}
						onRole={(role) => change({ role })}
						onAssist={(assist) => {
							change({ assist });
							const own = medicineFor("erection");
							if (assist && assistant().useHelper && own !== null)
								helper = own.id;
						}}
						onOff={(off) => (stepsOff = off)}
					/>
				{/if}
				{#if healthOn()}
					<PlanHealth
						at={draft.at}
						exact={draft.time === "time"}
						prep={wantedPrep}
						{helper}
						onChange={(part) => {
							if (part.prep !== undefined) prep = part.prep;
							if (part.helper !== undefined) helper = part.helper;
						}}
					/>
				{/if}
				<MultilineField
					label={t("added.private.meeting.note")}
					maxLength={MAX_NOTE}
					bind:value={() => draft.note, (note) => change({ note })}
				/>
				{#if draft.until !== null}
					<SwitchField
						title={t("added.meets.stay.askEach")}
						bind:checked={
							() => draft.askToLog,
							(askToLog) => change({ askToLog })
						}
					/>
				{/if}
				{#if canRemind}
					<SwitchField
						title={draft.time === "time"
							? t(remindNames[before])
							: t(remindNames.morning)}
						bind:checked={
							() => draft.remind, (remind) => change({ remind })
						}
					/>
					{#if draft.remind}
						{#if ownReminder}
							{#if draft.time === "time"}
								<ChoiceChips
									label={t("added.meets.remind.before")}
									options={remindTimes.map((value) => ({
										value,
										name: t(remindTimeNames[value]),
									}))}
									selected={[before]}
									onToggle={(remindBefore) =>
										change({ remindBefore })}
								/>
							{/if}
							<TextField
								label={t("added.meets.remind.ownText")}
								placeholder={planNames(draft)}
								maxLength={MAX_TEXT}
								bind:value={
									() => draft.remindText ?? "",
									(remindText) => change({ remindText })
								}
							/>
						{:else}
							<Button
								variant="ghost"
								class="self-start"
								onclick={() => (ownReminder = true)}
							>
								{t("added.meets.met.change")}
							</Button>
						{/if}
					{/if}
				{/if}
			</ResponsiveDialog.Body>
			<ResponsiveDialog.Footer drawerClass="pt-0">
				<Button
					size="lg"
					disabled={!valid}
					aria-busy={saving}
					onclick={save}
				>
					{t("common.actions.save")}
				</Button>
			</ResponsiveDialog.Footer>
		</ResponsiveDialog.Content>
	{/snippet}
</ResponsiveDialog.Root>
