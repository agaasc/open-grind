<script lang="ts">
	import { goto } from "$app/navigation";

	import TextField from "#lib/components/fields/TextField.svelte";
	import MedicineEditor from "#lib/components/health/MedicineEditor.svelte";
	import NumberRow from "#lib/components/health/NumberRow.svelte";
	import Row from "#lib/components/health/Row.svelte";
	import Rows from "#lib/components/health/Rows.svelte";
	import SwitchRow from "#lib/components/health/SwitchRow.svelte";
	import TimeRow from "#lib/components/health/TimeRow.svelte";
	import ChoiceChips from "#lib/components/private-history/ChoiceChips.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { act } from "#lib/health/act.ts";
	import { startOfDay } from "#lib/health/doses.ts";
	import {
		assistantOn,
		assistantThere,
		medicines,
		ownHealthSettings,
		updateHealthSettings,
	} from "#lib/health/health.svelte.ts";
	import {
		healthLocks,
		type HealthSettings,
		type Medicine,
		type WithId,
	} from "#lib/health/model.ts";
	import { formatClockTime } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";

	const MAX_TEXT = 40;

	const settings = $derived(ownHealthSettings());
	const change = (part: Partial<HealthSettings>) =>
		act(updateHealthSettings(part));

	let editing = $state<WithId<Medicine> | null>(null);
	let adding = $state(false);

	const whenOf = ({ use, times }: Medicine): string => {
		if (use === "doxy") return t("added.health.settings.afterBareback");
		if (["prepOnDemand", "erection", "stool"].includes(use))
			return t("added.health.settings.beforeMeet");
		return t("added.health.settings.everyDay", {
			times: times
				.map((time) =>
					formatClockTime(startOfDay(Date.now()) + time * 60_000),
				)
				.join(", "),
		});
	};
	const minutes = (count: number) =>
		t("added.health.settings.minutes", { count });
</script>

{#snippet heading(text: string, add?: () => void)}
	<div class="mt-1 flex items-center px-1">
		<h2 class="flex-1 text-sm font-semibold">{text}</h2>
		{#if add}
			<Button variant="link" class="-my-2 px-0" onclick={add}>
				{t("added.health.add")}
			</Button>
		{/if}
	</div>
{/snippet}

<div class="flex flex-col gap-3">
	{@render heading(
		t("added.health.settings.medicines"),
		() => (adding = true),
	)}
	{#if medicines().length > 0}
		<Rows>
			{#each medicines() as medicine (medicine.id)}
				<Row
					label={medicine.name}
					value={medicine.paused
						? t("added.health.medicine.paused")
						: whenOf(medicine)}
					onclick={() => (editing = medicine)}
				/>
			{/each}
		</Rows>
	{/if}

	{#if assistantThere()}
		<Rows>
			<Row
				label={t("added.health.bottom.title")}
				value={t(
					assistantOn()
						? "added.mymeets.settings.on"
						: "added.mymeets.settings.off",
				)}
				onclick={() => void goto("/settings/bottoming")}
			/>
		</Rows>
	{/if}

	{@render heading(t("added.health.settings.reminders"))}
	<Rows>
		<NumberRow
			label={t("added.health.settings.again")}
			value={settings.againMinutes}
			text={minutes(settings.againMinutes)}
			min={5}
			max={30}
			step={5}
			onChange={(againMinutes) => change({ againMinutes })}
		/>
		<NumberRow
			label={t("added.health.settings.snooze")}
			value={settings.snoozeMinutes}
			text={minutes(settings.snoozeMinutes)}
			min={5}
			max={120}
			step={5}
			onChange={(snoozeMinutes) => change({ snoozeMinutes })}
		/>
		<SwitchRow
			label={t("added.health.settings.nameOnButton")}
			checked={settings.nameOnButton}
			onChange={(nameOnButton) => change({ nameOnButton })}
		/>
	</Rows>
	<TextField
		label={t("added.health.settings.text")}
		placeholder={t("added.health.notice.pill")}
		maxLength={MAX_TEXT}
		bind:value={
			() => settings.lockedText, (lockedText) => change({ lockedText })
		}
	/>
	<Rows>
		<SwitchRow
			label={t("added.health.settings.alert")}
			checked={settings.alert}
			onChange={(alert) => change({ alert })}
		/>
		{#if settings.alert}
			<NumberRow
				label={t("added.health.settings.alertAfter")}
				value={settings.alertMinutes}
				text={minutes(settings.alertMinutes)}
				min={5}
				max={120}
				step={5}
				onChange={(alertMinutes) => change({ alertMinutes })}
			/>
		{/if}
	</Rows>

	{@render heading(t("added.health.settings.doxy"))}
	<Rows>
		<NumberRow
			label={t("added.health.settings.first")}
			value={settings.doxyFirstHours}
			min={1}
			max={24}
			onChange={(doxyFirstHours) => change({ doxyFirstHours })}
		/>
		<TimeRow
			label={t("added.health.settings.morning")}
			minutes={settings.doxyMorning}
			onChange={(doxyMorning) => change({ doxyMorning })}
		/>
		<NumberRow
			label={t("added.health.settings.last")}
			value={settings.doxyLastHours}
			min={1}
			max={24}
			onChange={(doxyLastHours) => change({ doxyLastHours })}
		/>
	</Rows>

	{@render heading(t("added.health.settings.tests"))}
	<Rows>
		<NumberRow
			label={t("added.health.settings.testEvery")}
			value={settings.testMonths}
			text={t("added.health.settings.months", {
				count: settings.testMonths,
			})}
			min={1}
			max={12}
			onChange={(testMonths) => change({ testMonths })}
		/>
		<NumberRow
			label={t("added.health.settings.remind")}
			value={settings.testRemindDays}
			max={30}
			onChange={(testRemindDays) => change({ testRemindDays })}
		/>
	</Rows>

	{@render heading(t("added.health.settings.hints"))}
	<Rows>
		<NumberRow
			label={t("added.health.settings.helper")}
			value={settings.helperHours}
			min={1}
			max={12}
			onChange={(helperHours) => change({ helperHours })}
		/>
		<SwitchRow
			label={t("added.health.settings.pep")}
			checked={settings.pepHint}
			onChange={(pepHint) => change({ pepHint })}
		/>
		<SwitchRow
			label={t("added.health.settings.marks")}
			checked={settings.marks}
			onChange={(marks) => change({ marks })}
		/>
	</Rows>

	{@render heading(t("added.health.settings.lock"))}
	<ChoiceChips
		label={t("added.health.settings.lock")}
		options={healthLocks.map((value) => ({
			value,
			name: t(`added.health.settings.lockWhen.${value}`),
		}))}
		selected={[settings.lockWhen]}
		onToggle={(lockWhen) => change({ lockWhen })}
	/>
</div>
{#if editing !== null}
	{#key editing.id}
		<MedicineEditor
			medicine={editing}
			bind:open={
				() => editing !== null,
				(open) => {
					if (!open) editing = null;
				}
			}
		/>
	{/key}
{/if}
<MedicineEditor medicine={null} bind:open={adding} />
