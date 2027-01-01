<script lang="ts">
	import ChoiceChips from "#lib/components/private-history/ChoiceChips.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { act } from "#lib/health/act.ts";
	import { stepName } from "#lib/health/bottoming.svelte.ts";
	import {
		assistant,
		changeAssistant,
		newPrep,
		prepLines,
	} from "#lib/health/health.svelte.ts";
	import { allowHealthReminders } from "#lib/health/reminders.svelte.ts";
	import { formatClockTime } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import { type Role, roles } from "#lib/private-history/model.ts";
	import Row from "../Row.svelte";
	import Rows from "../Rows.svelte";
	import SwitchRow from "../SwitchRow.svelte";

	/** What he is in this meet, and help to get ready when he bottoms. */
	let {
		at,
		role,
		assist,
		off,
		onRole,
		onAssist,
		onOff,
	}: {
		/** Null without a time, then there is nothing to count from. */
		at: number | null;
		role: Role | null;
		assist: boolean;
		off: string[];
		onRole: (role: Role | null) => void;
		onAssist: (assist: boolean) => void;
		onOff: (off: string[]) => void;
	} = $props();

	let notNow = $state(false);
	let showing = $state(false);
	const own = $derived(assistant());
	const mayBottom = $derived(role === "bottom" || role === "vers");
	const first = $derived(
		at === null
			? null
			: (prepLines(newPrep({ at, off }), Date.now()).find(
					({ state }) => state === "next",
				)?.from ?? null),
	);
	const firstText = $derived(
		first === null
			? t("added.health.bottom.needsTime")
			: t("added.health.bottom.first", { time: formatClockTime(first) }),
	);
	const steps = $derived(own.steps.filter(({ on }) => on));

	function choose(next: Role) {
		const to = role === next ? null : next;
		onRole(to);
		onAssist(own.on && (to === "bottom" || to === "vers"));
	}
	function use() {
		act(changeAssistant({ on: true }));
		onAssist(true);
		void allowHealthReminders();
	}
</script>

<section class="flex flex-col gap-2" data-slot="plan-assistant">
	<h3 class="px-1 text-sm font-medium">{t("added.health.bottom.role")}</h3>
	<ChoiceChips
		label={t("added.health.bottom.role")}
		options={roles.map((value) => ({
			value,
			name: t(`added.health.bottom.${value}`),
		}))}
		selected={role === null ? [] : [role]}
		onToggle={choose}
	/>
	{#if mayBottom && own.on}
		<Rows>
			<SwitchRow
				label={t("added.health.bottom.title")}
				checked={assist}
				onChange={onAssist}
			/>
			{#if assist}
				<Row
					label={t("added.health.bottom.stepsNow")}
					value={firstText}
					onclick={() => (showing = !showing)}
				/>
				{#if showing}
					{#each steps as step (step.id)}
						<SwitchRow
							label={stepName(step)}
							checked={!off.includes(step.id)}
							onChange={(on) =>
								onOff(
									on
										? off.filter((id) => id !== step.id)
										: [...off, step.id],
								)}
						/>
					{/each}
				{/if}
			{/if}
		</Rows>
	{:else if mayBottom && own.ask && !notNow}
		<div
			class="flex flex-col gap-3 rounded-3xl bg-primary/15 p-4"
			role="group"
			aria-label={t("added.health.bottom.askTitle")}
		>
			<h4 class="text-lg font-semibold">
				{t("added.health.bottom.askTitle")}
			</h4>
			<p class="text-sm">
				{t("added.health.bottom.askText")}
				{firstText}.
			</p>
			<div class="flex gap-2">
				<Button size="lg" class="flex-1" onclick={use}>
					{t("added.health.bottom.yes")}
				</Button>
				<Button
					size="lg"
					variant="ghost"
					class="flex-1 bg-background"
					onclick={() => (notNow = true)}
				>
					{t("added.health.bottom.notNow")}
				</Button>
			</div>
			<Button
				variant="link"
				class="self-center"
				onclick={() => act(changeAssistant({ ask: false }))}
			>
				{t("added.health.bottom.never")}
			</Button>
		</div>
	{/if}
</section>
