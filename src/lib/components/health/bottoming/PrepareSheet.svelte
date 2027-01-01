<script lang="ts">
	import ChoiceChips from "#lib/components/private-history/ChoiceChips.svelte";
	import { rinsesToday } from "#lib/health/bottoming.ts";
	import { minutesNow } from "#lib/health/days.ts";
	import { startOfDay } from "#lib/health/doses.ts";
	import {
		assistant,
		changeAssistant,
		healthItems,
		newPrep,
		prepLines,
		startPrep,
	} from "#lib/health/health.svelte.ts";
	import { allowHealthReminders } from "#lib/health/reminders.svelte.ts";
	import { formatClockTime } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import HealthSheet from "../HealthSheet.svelte";
	import Rows from "../Rows.svelte";
	import TimeRow from "../TimeRow.svelte";
	import Warning from "../Warning.svelte";

	/** For a meet without a plan, or for another time on the same day. */
	let { open = $bindable() }: { open: boolean } = $props();

	const HOUR = 60 * 60_000;
	const NINE = 21 * 60;
	type Choice = "in2h" | "tonight";
	let choice = $state<Choice | null>("in2h");
	let minutes = $state(0);
	$effect(() => {
		if (open) choose("in2h");
	});
	function choose(next: Choice) {
		choice = next;
		minutes = next === "tonight" ? NINE : minutesNow(Date.now() + 2 * HOUR);
	}
	/** What is over today is meant for tomorrow. */
	const at = $derived.by(() => {
		const today = new Date(startOfDay(Date.now())).setMinutes(minutes);
		if (today > Date.now()) return today;
		const day = new Date(today);
		return day.setDate(day.getDate() + 1);
	});
	const first = $derived(
		prepLines(newPrep({ at }), Date.now()).find(
			({ state }) => state === "next",
		),
	);
	const today = $derived(rinsesToday(healthItems("prep"), Date.now()));
</script>

<HealthSheet
	bind:open
	title={t("added.health.bottom.later")}
	onsave={async () => {
		if (!assistant().on) await changeAssistant({ on: true });
		await startPrep(at);
		void allowHealthReminders();
	}}
>
	<ChoiceChips
		label={t("added.health.bottom.around")}
		options={(["in2h", "tonight"] as const).map((value) => ({
			value,
			name: t(`added.health.bottom.${value}`),
		}))}
		selected={choice === null ? [] : [choice]}
		onToggle={choose}
	/>
	<Rows>
		<TimeRow
			label={t("added.health.bottom.around")}
			{minutes}
			onChange={(next) => {
				choice = null;
				minutes = next;
			}}
		/>
	</Rows>
	{#if first}
		<p class="px-1 text-sm">
			{t("added.health.bottom.first", {
				time: formatClockTime(first.from),
			})}
		</p>
	{/if}
	{#if today > 0}
		<p class="px-1 text-sm">
			{t("added.health.bottom.todaySoFar", { count: today })}
		</p>
		<Warning text={t("added.health.bottom.plenty")} />
	{/if}
</HealthSheet>
