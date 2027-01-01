<script lang="ts">
	import PlusIcon from "phosphor-svelte/lib/PlusIcon";
	import XIcon from "phosphor-svelte/lib/XIcon";
	import { untrack } from "svelte";

	import TextField from "#lib/components/fields/TextField.svelte";
	import ChoiceChips from "#lib/components/private-history/ChoiceChips.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { startOfDay } from "#lib/health/doses.ts";
	import {
		changeHealth,
		healthItems,
		leftOf,
		saveHealth,
	} from "#lib/health/health.svelte.ts";
	import {
		type Medicine,
		type MedicineKind,
		medicineKinds,
		type WithId,
	} from "#lib/health/model.ts";
	import { allowHealthReminders } from "#lib/health/reminders.svelte.ts";
	import { t } from "#lib/i18n/index.ts";
	import AskDelete from "./AskDelete.svelte";
	import HealthSheet from "./HealthSheet.svelte";
	import NumberRow from "./NumberRow.svelte";
	import Rows from "./Rows.svelte";
	import SwitchRow from "./SwitchRow.svelte";
	import TimeRow from "./TimeRow.svelte";
	import Warning from "./Warning.svelte";

	const TEN_AT_NIGHT = 22 * 60;
	const MAX_NAME = 40;

	let {
		medicine,
		open = $bindable(),
	}: {
		/** Null to add one. */
		medicine: WithId<Medicine> | null;
		open: boolean;
	} = $props();

	const isDailyUse = (use: MedicineKind) =>
		["hiv", "prepDaily", "other"].includes(use);
	const defaultName = (use: MedicineKind) =>
		use === "other" ? "" : t(`added.health.medicine.defaultName.${use}`);

	function begin(): Medicine {
		if (medicine !== null) {
			const { id: _, ...draft } = medicine;
			return draft;
		}
		return {
			...{ kind: "medicine", use: "prepDaily", pills: 1, left: null },
			name: defaultName("prepDaily"),
			...{ times: [TEN_AT_NIGHT], leftAt: 0, warnDays: 7, alert: true },
			...{ boosted: false, paused: false, since: Date.now() },
		};
	}
	let draft = $state.raw<Medicine>(untrack(begin));
	/** What there is now, not what was counted once. */
	let left = $state<number | null>(null);
	let leftBefore: number | null = null;
	let asking = $state(false);

	$effect(() => {
		if (!open) return;
		untrack(() => {
			draft = begin();
			left = medicine === null ? null : leftOf(medicine);
			leftBefore = left;
			asking = false;
		});
	});
	/** A plan or the bottoming assistant says when, not the medicine. */
	const isForMeet = $derived(
		draft.use === "erection" || draft.use === "stool",
	);
	const change = (part: Partial<Medicine>) => (draft = { ...draft, ...part });

	function choose(use: MedicineKind) {
		const isOwn =
			draft.name !== "" && draft.name !== defaultName(draft.use);
		change({
			use,
			name: isOwn ? draft.name : defaultName(use),
			// 200 mg are mostly two tablets of 100.
			pills: use === "doxy" ? 2 : 1,
			times: isDailyUse(use)
				? draft.times.length > 0
					? draft.times
					: [TEN_AT_NIGHT]
				: [],
		});
	}

	async function save() {
		const now = Date.now();
		const isNew = medicine === null;
		await saveHealth(
			{
				...draft,
				name: draft.name.trim(),
				times: [...new Set(draft.times)].sort((a, b) => a - b),
				// Counted now, or going on from when it was counted.
				...(left === leftBefore && !isNew ? {} : { left, leftAt: now }),
				since: isNew ? startOfDay(now) : draft.since,
			},
			medicine?.id,
		);
		void allowHealthReminders();
	}

	async function remove() {
		if (medicine === null) return;
		const { id } = medicine;
		await changeHealth([
			{ id, item: null },
			...healthItems("dose")
				.filter((dose) => dose.medicine === id)
				.map((dose) => ({ id: dose.id, item: null })),
		]);
		open = false;
	}
</script>

<HealthSheet
	bind:open
	title={medicine?.name ?? t("added.health.medicine.new")}
	onsave={save}
	canSave={draft.name.trim() !== ""}
	removeLabel={t("added.health.medicine.delete")}
	onremove={medicine === null ? undefined : () => (asking = true)}
>
	<ChoiceChips
		label={t("added.health.medicine.new")}
		options={medicineKinds.map((value) => ({
			value,
			name: t(`added.health.medicine.use.${value}`),
		}))}
		selected={[draft.use]}
		onToggle={choose}
	/>
	<TextField
		label={t("added.health.medicine.name")}
		maxLength={MAX_NAME}
		bind:value={() => draft.name, (name) => change({ name })}
	/>
	<Rows>
		{#each draft.times as minutes, index (index)}
			<TimeRow
				label={t("added.health.medicine.time")}
				{minutes}
				onChange={(next) =>
					change({ times: draft.times.with(index, next) })}
			>
				{#snippet end()}
					{#if draft.times.length > 1}
						<Button
							variant="ghost"
							size="icon"
							aria-label={t("added.health.remove")}
							onclick={() =>
								change({
									times: draft.times.toSpliced(index, 1),
								})}
						>
							<XIcon weight="bold" />
						</Button>
					{/if}
				{/snippet}
			</TimeRow>
		{/each}
		{#if isDailyUse(draft.use)}
			<Button
				variant="ghost"
				class="self-start"
				onclick={() => change({ times: [...draft.times, 9 * 60] })}
			>
				<PlusIcon weight="bold" />
				{t("added.health.medicine.addTime")}
			</Button>
		{/if}
		{#if draft.use !== "prepOnDemand"}
			<NumberRow
				label={t("added.health.medicine.pills")}
				value={draft.pills}
				min={1}
				max={12}
				onChange={(pills) => change({ pills })}
			/>
		{/if}
	</Rows>
	<Rows>
		<SwitchRow
			label={t("added.health.medicine.count")}
			checked={left !== null}
			onChange={(on) => (left = on ? 30 : null)}
		/>
		{#if left !== null}
			<NumberRow
				label={t("added.health.medicine.left")}
				value={left}
				onChange={(next) => (left = next)}
			/>
			{#if draft.times.length > 0}
				<NumberRow
					label={t("added.health.medicine.warn")}
					value={draft.warnDays}
					max={60}
					onChange={(warnDays) => change({ warnDays })}
				/>
			{/if}
			<div class="flex gap-2 py-2">
				<Button
					class="flex-1"
					onclick={() => (left = (left ?? 0) + 30)}
				>
					{t("added.health.medicine.add30")}
				</Button>
				<input
					type="number"
					inputmode="numeric"
					min="1"
					max="999"
					aria-label={t("added.health.medicine.howMany")}
					placeholder={t("added.health.medicine.addSome")}
					class="min-h-10 min-w-0 flex-1 rounded-full bg-background px-4 text-center"
					onchange={({ currentTarget }) => {
						const more = Math.round(currentTarget.valueAsNumber);
						if (more > 0) left = Math.min(999, (left ?? 0) + more);
						currentTarget.value = "";
					}}
				/>
			</div>
		{/if}
	</Rows>
	{#if draft.use === "stool"}
		<Warning text={t("added.health.bottom.stoolWarn")} />
	{/if}
	{#if !isForMeet || medicine !== null}
		<Rows>
			{#if !isForMeet}
				<SwitchRow
					label={t("added.health.medicine.alert")}
					checked={draft.alert}
					onChange={(alert) => change({ alert })}
				/>
			{/if}
			{#if draft.use === "hiv" || draft.use === "other"}
				<SwitchRow
					label={t("added.health.medicine.boosted")}
					checked={draft.boosted}
					onChange={(boosted) => change({ boosted })}
				/>
			{/if}
			{#if medicine !== null}
				<SwitchRow
					label={t("added.health.medicine.paused")}
					checked={draft.paused}
					onChange={(paused) => change({ paused })}
				/>
			{/if}
		</Rows>
	{/if}
</HealthSheet>
<AskDelete
	bind:open={asking}
	title={t("added.health.medicine.deleteTitle")}
	text={t("added.health.medicine.deleteText")}
	onyes={remove}
/>
