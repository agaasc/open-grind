<script lang="ts">
	import PillIcon from "phosphor-svelte/lib/PillIcon";
	import PlusIcon from "phosphor-svelte/lib/PlusIcon";

	import { Button } from "#lib/components/ui/button/index.ts";
	import { act } from "#lib/health/act.ts";
	import {
		assistant,
		changeAssistant,
		medicineFor,
		ownHealthSettings,
		updateHealthSettings,
	} from "#lib/health/health.svelte.ts";
	import { spanText } from "#lib/health/bottoming.svelte.ts";
	import { t } from "#lib/i18n/index.ts";
	import HealthSheet from "../HealthSheet.svelte";
	import MedicineEditor from "../MedicineEditor.svelte";
	import NumberRow from "../NumberRow.svelte";
	import Rows from "../Rows.svelte";
	import SwitchRow from "../SwitchRow.svelte";
	import Warning from "../Warning.svelte";

	/** Only what is in his own medicines, and only when he wants it. */
	let { open = $bindable() }: { open: boolean } = $props();
	let adding = $state(false);

	const own = $derived(assistant());
	const helper = $derived(medicineFor("erection"));
	const stool = $derived(medicineFor("stool"));
	const hours = $derived(ownHealthSettings().helperHours);
	const meal = $derived(
		own.steps.find(({ kind }) => kind === "meal")?.from ?? 180,
	);
</script>

<HealthSheet bind:open title={t("added.health.bottom.medicines")}>
	{#if helper === null && stool === null}
		<div class="flex flex-col items-center gap-3 py-6 text-center">
			<span
				class="grid size-18 place-items-center rounded-full bg-primary/15 text-primary"
				aria-hidden="true"
			>
				<PillIcon weight="fill" class="size-8" />
			</span>
			<h3 class="text-lg font-semibold">
				{t("added.health.bottom.none")}
			</h3>
			<p class="text-muted-foreground">
				{t("added.health.bottom.noneText")}
			</p>
		</div>
	{/if}
	{#if helper !== null}
		<Rows label={helper.name}>
			<SwitchRow
				label={helper.name}
				checked={own.useHelper}
				onChange={(useHelper) => act(changeAssistant({ useHelper }))}
			/>
			{#if own.useHelper}
				<NumberRow
					label={t("added.health.bottom.before")}
					value={hours}
					text={spanText(hours * 60)}
					min={1}
					max={12}
					onChange={(helperHours) =>
						act(updateHealthSettings({ helperHours }))}
				/>
			{/if}
		</Rows>
		<Warning text={t("added.health.bottom.helperWarn")} />
	{/if}
	{#if stool !== null}
		<Rows label={stool.name}>
			<SwitchRow
				label={stool.name}
				checked={own.useStool}
				onChange={(useStool) => act(changeAssistant({ useStool }))}
			/>
			{#if own.useStool}
				<SwitchRow
					label={t("added.health.bottom.withMeal")}
					checked={own.stoolBefore === null}
					onChange={(on) =>
						act(changeAssistant({ stoolBefore: on ? null : meal }))}
				/>
				{#if own.stoolBefore !== null}
					<NumberRow
						label={t("added.health.bottom.before")}
						value={own.stoolBefore}
						text={spanText(own.stoolBefore)}
						max={1440}
						step={15}
						onChange={(stoolBefore) =>
							act(changeAssistant({ stoolBefore }))}
					/>
				{/if}
			{/if}
		</Rows>
		<Warning text={t("added.health.bottom.stoolWarn")} />
	{/if}
	{#if helper !== null || stool !== null}
		<p class="px-1 text-sm text-muted-foreground">
			{t("added.health.bottom.pharmacist")}
		</p>
	{/if}
	<Button variant="secondary" size="lg" onclick={() => (adding = true)}>
		<PlusIcon weight="bold" />
		{t("added.health.bottom.addOwn")}
	</Button>
</HealthSheet>
<MedicineEditor medicine={null} bind:open={adding} />
