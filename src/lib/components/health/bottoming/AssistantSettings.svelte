<script lang="ts">
	import { act } from "#lib/health/act.ts";
	import {
		spanText,
		stepName,
		stepWhen,
	} from "#lib/health/bottoming.svelte.ts";
	import {
		assistant,
		changeAssistant,
		medicineFor,
	} from "#lib/health/health.svelte.ts";
	import {
		type Assistant,
		type AssistantStep,
		defaultAssistant,
	} from "#lib/health/model.ts";
	import { allowHealthReminders } from "#lib/health/reminders.svelte.ts";
	import { formatList } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import AskDelete from "../AskDelete.svelte";
	import NumberRow from "../NumberRow.svelte";
	import Row from "../Row.svelte";
	import Rows from "../Rows.svelte";
	import SwitchRow from "../SwitchRow.svelte";
	import AssistantMedicines from "./AssistantMedicines.svelte";
	import FoodLists from "./FoodLists.svelte";
	import StepEditor from "./StepEditor.svelte";

	const own = $derived(assistant());
	const change = (part: Partial<Assistant>) => act(changeAssistant(part));
	const times = (count: number) => t("added.health.bottom.times", { count });
	const used = $derived(
		formatList(
			[
				own.useHelper ? medicineFor("erection") : null,
				own.useStool ? medicineFor("stool") : null,
			].flatMap((one) => (one === null ? [] : [one.name])),
		),
	);

	let editing = $state.raw<AssistantStep | null>(null);
	let stepOpen = $state(false);
	let foodOpen = $state(false);
	let medicinesOpen = $state(false);
	let resetting = $state(false);
	function edit(step: AssistantStep | null) {
		editing = step;
		stepOpen = true;
	}
</script>

{#snippet heading(text: string)}
	<h2 class="mt-1 px-1 text-sm font-semibold">{text}</h2>
{/snippet}

<div class="flex flex-col gap-3" data-slot="assistant-settings">
	<Rows>
		<SwitchRow
			label={t("added.health.bottom.useFor")}
			checked={own.on}
			onChange={(on) => {
				change({ on });
				if (on) void allowHealthReminders();
			}}
		/>
		<SwitchRow
			label={t("added.health.bottom.askMe")}
			checked={own.ask}
			onChange={(ask) => change({ ask })}
		/>
	</Rows>
	{@render heading(t("added.health.bottom.steps"))}
	<Rows>
		{#each own.steps as step (step.id)}
			<Row
				label={stepName(step)}
				value={step.on
					? stepWhen(step)
					: t("added.health.medicine.paused")}
				onclick={() => edit(step)}
			/>
		{/each}
		<Row
			label={t("added.health.bottom.addStep")}
			onclick={() => edit(null)}
		/>
	</Rows>
	{@render heading(t("added.health.bottom.rinsing"))}
	<Rows>
		<NumberRow
			label={t("added.health.bottom.usual")}
			value={own.rinses}
			text={times(own.rinses)}
			min={1}
			max={own.most}
			onChange={(rinses) => change({ rinses })}
		/>
		<NumberRow
			label={t("added.health.bottom.waitBetween")}
			value={own.waitSeconds}
			text={spanText(own.waitSeconds / 60)}
			min={60}
			max={3600}
			step={30}
			onChange={(waitSeconds) => change({ waitSeconds })}
		/>
		<NumberRow
			label={t("added.health.bottom.most")}
			value={own.most}
			text={times(own.most)}
			min={own.rinses}
			max={5}
			onChange={(most) => change({ most })}
		/>
	</Rows>
	{@render heading(t("added.health.bottom.medicines"))}
	<Rows>
		<Row
			label={t("added.health.bottom.fromOwn")}
			value={used || t("added.health.bottom.noMedicine")}
			onclick={() => (medicinesOpen = true)}
		/>
	</Rows>
	{@render heading(t("added.health.bottom.reminders"))}
	<Rows>
		<SwitchRow
			label={t("added.health.bottom.discreet")}
			checked={own.discreet}
			onChange={(discreet) => change({ discreet })}
		/>
		<SwitchRow
			label={t("added.health.bottom.loud")}
			checked={own.loud}
			onChange={(loud) => change({ loud })}
		/>
	</Rows>
	<Rows>
		<Row
			label={t("added.health.bottom.foodLists")}
			onclick={() => (foodOpen = true)}
		/>
		<Row
			label={t("added.health.bottom.reset")}
			onclick={() => (resetting = true)}
		/>
	</Rows>
</div>
{#key editing?.id}
	<StepEditor step={editing} bind:open={stepOpen} />
{/key}
<FoodLists bind:open={foodOpen} />
<AssistantMedicines bind:open={medicinesOpen} />
<AskDelete
	bind:open={resetting}
	title={t("added.health.bottom.resetTitle")}
	text={t("added.health.bottom.resetText")}
	onyes={async () => {
		await changeAssistant({ ...defaultAssistant, on: own.on });
		resetting = false;
	}}
/>
