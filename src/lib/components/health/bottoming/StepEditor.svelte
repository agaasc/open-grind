<script lang="ts">
	import { untrack } from "svelte";

	import MultilineField from "#lib/components/fields/MultilineField.svelte";
	import TextField from "#lib/components/fields/TextField.svelte";
	import ChoiceChips from "#lib/components/private-history/ChoiceChips.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import {
		spanText,
		stepName,
		stepText,
	} from "#lib/health/bottoming.svelte.ts";
	import { assistant, changeAssistant } from "#lib/health/health.svelte.ts";
	import { type AssistantStep, defaultSteps } from "#lib/health/model.ts";
	import { t } from "#lib/i18n/index.ts";
	import HealthSheet from "../HealthSheet.svelte";
	import NumberRow from "../NumberRow.svelte";
	import Rows from "../Rows.svelte";
	import SwitchRow from "../SwitchRow.svelte";

	let {
		step,
		open = $bindable(),
	}: {
		/** Null to add one of his own. */
		step: AssistantStep | null;
		open: boolean;
	} = $props();

	const begin = (): AssistantStep =>
		step === null
			? {
					...{ id: crypto.randomUUID(), kind: "own", name: "" },
					...{ text: "", anchor: "meet", from: 60, until: null },
					...{ on: true, remind: true },
				}
			: { ...step, name: stepName(step), text: stepText(step) };
	let draft = $state.raw<AssistantStep>(untrack(begin));
	$effect(() => {
		if (open) untrack(() => (draft = begin()));
	});
	const change = (part: Partial<AssistantStep>) =>
		(draft = { ...draft, ...part });
	const isMeal = $derived(draft.kind === "meal");
	const after = $derived(draft.anchor === "meal");
	/** Before the meet the later one is the smaller number. */
	const valid = $derived(
		draft.name.trim() !== "" &&
			(draft.until === null ||
				(after ? draft.until > draft.from : draft.until < draft.from)),
	);

	const save = (next: AssistantStep | null) => {
		const { steps } = assistant();
		const { id } = draft;
		if (next === null)
			return changeAssistant({
				steps: steps.filter((one) => one.id !== id),
			});
		return changeAssistant({
			steps: steps.some((one) => one.id === id)
				? steps.map((one) => (one.id === id ? next : one))
				: [...steps, next],
		});
	};
	const original = $derived(defaultSteps.find(({ id }) => id === draft.id));
	/** His own words only when they are not those of the app. */
	function toSave(): AssistantStep {
		const own = { name: draft.name.trim(), text: draft.text.trim() };
		const plain = { ...draft, name: "", text: "" };
		return {
			...draft,
			name:
				draft.kind !== "own" && own.name === stepName(plain)
					? ""
					: own.name,
			text: own.text === stepText(plain) ? "" : own.text,
		};
	}
	const STEP = 5;
	const MOST = 24 * 60;
</script>

<HealthSheet
	bind:open
	title={step === null ? t("added.health.bottom.addStep") : stepName(step)}
	canSave={valid}
	onsave={() => save(toSave())}
	removeLabel={t("added.health.bottom.deleteStep")}
	onremove={step?.kind === "own"
		? () => void save(null).then(() => (open = false))
		: undefined}
>
	<Rows>
		<NumberRow
			label={t(
				after
					? "added.health.bottom.fromAfter"
					: "added.health.bottom.fromBefore",
			)}
			value={draft.from}
			text={spanText(draft.from)}
			max={MOST}
			step={STEP}
			onChange={(from) => change({ from })}
		/>
		<SwitchRow
			label={t("added.health.bottom.hasEnd")}
			checked={draft.until !== null}
			onChange={(on) =>
				change({
					until: on
						? after
							? draft.from + 30
							: Math.max(0, draft.from - 30)
						: null,
				})}
		/>
		{#if draft.until !== null}
			<NumberRow
				label={t(
					after
						? "added.health.bottom.untilAfter"
						: "added.health.bottom.untilBefore",
				)}
				value={draft.until}
				text={spanText(draft.until)}
				max={MOST}
				step={STEP}
				onChange={(until) => change({ until })}
			/>
		{/if}
	</Rows>
	{#if !isMeal}
		<section class="flex flex-col gap-2">
			<h3 class="px-1 text-sm font-semibold">
				{t("added.health.bottom.counted")}
			</h3>
			<ChoiceChips
				label={t("added.health.bottom.counted")}
				options={[
					{
						value: "meet" as const,
						name: t("added.health.bottom.countMeet"),
					},
					{
						value: "meal" as const,
						name: t("added.health.bottom.countMeal"),
					},
				]}
				selected={[draft.anchor]}
				onToggle={(anchor) => {
					if (anchor !== draft.anchor)
						change({
							...{ anchor, from: draft.until ?? draft.from },
							until: draft.until === null ? null : draft.from,
						});
				}}
			/>
		</section>
	{/if}
	<TextField
		label={t("added.health.bottom.name")}
		maxLength={40}
		bind:value={() => draft.name, (name) => change({ name })}
	/>
	<MultilineField
		label={t("added.health.bottom.says")}
		maxLength={200}
		bind:value={() => draft.text, (text) => change({ text })}
	/>
	<Rows>
		<SwitchRow
			label={t("added.health.bottom.useStep")}
			checked={draft.on}
			onChange={(on) => change({ on })}
		/>
		<SwitchRow
			label={t("added.health.bottom.remindMe")}
			checked={draft.remind}
			onChange={(remind) => change({ remind })}
		/>
	</Rows>
	{#if original}
		<Button
			variant="secondary"
			onclick={() =>
				(draft = {
					...original,
					...{ name: stepName(original), text: stepText(original) },
				})}
		>
			{t("added.health.bottom.resetOne")}
		</Button>
	{/if}
</HealthSheet>
