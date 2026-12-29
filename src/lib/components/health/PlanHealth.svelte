<script lang="ts">
	import {
		medicineFor,
		ownHealthSettings,
		waitUntil,
	} from "#lib/health/health.svelte.ts";
	import { DAY, HOUR, onDemandStart } from "#lib/health/rules.ts";
	import { longDay } from "#lib/health/who.svelte.ts";
	import { formatClockTime, formatDate } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import Row from "./Row.svelte";
	import Rows from "./Rows.svelte";
	import SwitchRow from "./SwitchRow.svelte";
	import Warning from "./Warning.svelte";

	/** What to take for a meet, for the medicines that he uses. */
	let {
		at,
		exact,
		prep,
		helper,
		onChange,
	}: {
		at: number | null;
		/** Without a time there is nothing to count from. */
		exact: boolean;
		prep: string | null;
		helper: string | null;
		onChange: (part: {
			prep?: string | null;
			helper?: string | null;
		}) => void;
	} = $props();

	const onDemand = $derived(medicineFor("prepOnDemand"));
	const erection = $derived(medicineFor("erection"));
	const wait = $derived(waitUntil(Date.now()));
	const time = (when: number) =>
		`${formatDate({ date: when, preset: "weekdayMonthDay" })} ${formatClockTime(when)}`;
	const hours = (count: number) =>
		t("added.health.plan.after", { hours: String(count) });
</script>

{#if wait !== null && (at === null || at < wait)}
	<Warning text={t("added.health.warn.wait", { date: longDay(wait) })} />
{/if}
{#if exact && at !== null && (onDemand !== null || erection !== null)}
	<section class="flex flex-col gap-2" data-slot="plan-health">
		<h3 class="px-1 text-sm font-medium">{t("added.health.tab")}</h3>
		{#if onDemand !== null}
			<Rows>
				<SwitchRow
					label={t("added.health.plan.prep")}
					checked={prep !== null}
					onChange={(on) =>
						onChange({ prep: on ? onDemand.id : null })}
				/>
				{#if prep !== null}
					{@const { from, to } = onDemandStart(at)}
					<Row
						label={t("added.health.plan.first")}
						value={t("added.health.plan.window", {
							from: time(from),
							to: time(to),
						})}
					/>
					<Row
						label={t("added.health.plan.one")}
						value={hours(DAY / HOUR)}
					/>
					<Row
						label={t("added.health.plan.one")}
						value={hours((2 * DAY) / HOUR)}
					/>
				{/if}
			</Rows>
		{/if}
		{#if erection !== null}
			<Rows>
				<SwitchRow
					label={t("added.health.plan.helper", {
						name: erection.name,
						time: formatClockTime(
							at - ownHealthSettings().helperHours * HOUR,
						),
					})}
					checked={helper !== null}
					onChange={(on) =>
						onChange({ helper: on ? erection.id : null })}
				/>
			</Rows>
			{#if helper !== null}
				<Warning
					text={t("added.health.warn.poppers", {
						name: erection.name,
					})}
				/>
			{/if}
		{/if}
	</section>
{/if}
