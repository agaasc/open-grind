<script lang="ts">
	import CaretLeftIcon from "phosphor-svelte/lib/CaretLeftIcon";
	import CaretRightIcon from "phosphor-svelte/lib/CaretRightIcon";

	import { Button } from "#lib/components/ui/button/index.ts";
	import {
		daysOf,
		type DayState,
		dosesPerMonth,
		isDaily,
		regularity,
		startOfDay,
	} from "#lib/health/doses.ts";
	import { healthItems, medicines } from "#lib/health/health.svelte.ts";
	import { shortDay } from "#lib/health/who.svelte.ts";
	import { formatDate, formatInteger } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import { getNow } from "#lib/util/now.ts";

	const now = $derived(getNow());
	/** Those with a time of the day first: they have the calendar. */
	const all = $derived(
		medicines().toSorted((a, b) => Number(isDaily(b)) - Number(isDaily(a))),
	);
	let chosen = $state<string | null>(null);
	const medicine = $derived(
		all.find(({ id }) => id === chosen) ?? all[0] ?? null,
	);
	/** Months back from this one. */
	let back = $state(0);
	const month = $derived.by(() => {
		const first = new Date(now);
		first.setDate(1);
		first.setMonth(first.getMonth() - back);
		return first.getTime();
	});
	const doses = $derived(healthItems("dose"));
	const days = $derived(
		medicine === null ? [] : daysOf({ medicine, doses, month, now }),
	);
	const how = $derived(regularity(days));
	/** Monday first, as in the calendar of the meets. */
	const lead = $derived((new Date(month).getDay() + 6) % 7);
	const bars = $derived(
		medicine === null
			? []
			: dosesPerMonth({ medicine: medicine.id, doses, now }),
	);
	const most = $derived(Math.max(1, ...bars.map(({ count }) => count)));

	const looks: Record<DayState, string> = {
		taken: "bg-green-400/20 text-green-200",
		late: "bg-primary/25 text-primary",
		missed: "bg-red-400/25 text-red-200",
		skipped: "bg-background text-muted-foreground line-through",
		none: "text-muted-foreground",
	};
	const monthName = (at: number) => formatDate({ date: at, preset: "month" });
</script>

{#if medicine === null}
	<p class="py-10 text-center text-muted-foreground">
		{t("added.health.history.none")}
	</p>
{:else}
	<div
		role="group"
		aria-label={t("added.health.settings.medicines")}
		class="flex flex-wrap gap-2"
	>
		{#each all as { id, name } (id)}
			<button
				type="button"
				aria-pressed={medicine.id === id}
				onclick={() => (chosen = id)}
				class="min-h-10 rounded-full bg-secondary px-4 text-sm font-medium aria-pressed:bg-primary aria-pressed:text-primary-foreground"
			>
				{name}
			</button>
		{/each}
	</div>
	{#if how !== null && isDaily(medicine)}
		<dl class="grid grid-cols-3 gap-2">
			{#each [{ value: `${formatInteger(how.percent)}%`, name: t( "added.health.history.in", { month: monthName(month) }, ) }, { value: formatInteger(how.taken), name: t("added.health.history.taken") }, { value: formatInteger(how.missed), name: t("added.health.history.missed") }] as { value, name } (name)}
				<div
					class="flex flex-col-reverse justify-end rounded-2xl bg-secondary px-4 py-3"
				>
					<dt class="text-xs text-muted-foreground">{name}</dt>
					<dd class="text-2xl font-semibold">{value}</dd>
				</div>
			{/each}
		</dl>
	{/if}
	<section class="flex flex-col gap-3 rounded-2xl bg-secondary p-4">
		<div class="flex items-center">
			<h2 class="flex-1 font-semibold">
				{formatDate({ date: month, preset: "monthYear" })}
			</h2>
			<Button
				variant="ghost"
				size="icon"
				aria-label={t("added.health.history.before")}
				onclick={() => (back += 1)}
			>
				<CaretLeftIcon weight="bold" class="rtl:-scale-x-100" />
			</Button>
			<Button
				variant="ghost"
				size="icon"
				disabled={back === 0}
				aria-label={t("added.health.history.after")}
				onclick={() => (back -= 1)}
			>
				<CaretRightIcon weight="bold" class="rtl:-scale-x-100" />
			</Button>
		</div>
		<ol class="grid grid-cols-7 gap-1.5">
			{#each days as { day, state }, index (day)}
				<li
					style:grid-column-start={index === 0 ? lead + 1 : undefined}
					aria-label={t(`added.health.history.dayState.${state}`, {
						date: shortDay(day),
					})}
					class={[
						"grid aspect-square place-items-center rounded-full text-sm font-semibold",
						looks[state],
						day === startOfDay(now) && "ring-2 ring-primary",
					]}
				>
					{formatInteger(new Date(day).getDate())}
				</li>
			{/each}
		</ol>
		{#if isDaily(medicine)}
			<ul class="flex flex-wrap gap-4 text-sm" aria-hidden="true">
				{#each [{ look: looks.taken, name: t("added.health.history.takenKey") }, { look: looks.late, name: t("added.health.history.late") }, { look: looks.missed, name: t("added.health.history.missedKey") }] as { look, name } (name)}
					<li class="flex items-center gap-1.5">
						<span class={["size-3.5 rounded-full", look]}></span>
						{name}
					</li>
				{/each}
			</ul>
		{/if}
	</section>
	{#if !isDaily(medicine)}
		<section class="flex flex-col gap-3 rounded-2xl bg-secondary p-4">
			<h2 class="font-semibold">
				{t("added.health.history.perMonth", { name: medicine.name })}
			</h2>
			<ol class="flex h-32 items-end gap-2">
				{#each bars as { month: of, count } (of)}
					<li
						class="flex h-full flex-1 flex-col items-center justify-end gap-1.5 text-xs"
					>
						<span class="font-semibold">{formatInteger(count)}</span
						>
						<span
							class="w-6 rounded-md bg-primary"
							style:height="{(count / most) * 70}%"
							aria-hidden="true"
						></span>
						<span class="text-muted-foreground">
							{monthName(of).slice(0, 3)}
						</span>
					</li>
				{/each}
			</ol>
		</section>
	{/if}
{/if}
