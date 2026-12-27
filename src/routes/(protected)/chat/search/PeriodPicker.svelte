<script lang="ts">
	import CalendarBlankIcon from "phosphor-svelte/lib/CalendarBlankIcon";
	import XIcon from "phosphor-svelte/lib/XIcon";

	import { onMount } from "svelte";

	import { Button } from "#lib/components/ui/button/index.ts";
	import * as ResponsiveDialog from "#lib/components/ui/responsive-dialog/index.ts";
	import { formatDate } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import { searchState } from "#lib/search/search-state.svelte.ts";
	import {
		dayAsDate,
		dayOf,
		lastDays,
		orderedPeriod,
		type Period,
	} from "#lib/search/period.ts";

	let { period = $bindable() }: { period: Period | null } = $props();

	const uid = $props.id();
	const QUICK = [
		["added.search.date.today", 1],
		["added.search.date.week", 7],
		["added.search.date.month", 30],
		["added.search.date.year", 365],
	] as const;

	let open = $state(false);
	onMount(() => {
		open = searchState.askDate;
		searchState.askDate = false;
	});
	let from = $state("");
	let to = $state("");

	const shown = (day: string) =>
		formatDate({ date: dayAsDate(day), preset: "dayMonthYear" });
	const label = $derived.by(() => {
		if (period === null) return t("added.search.date.any");
		if (period.from === null)
			return t("added.search.date.until", {
				date: shown(period.to ?? ""),
			});
		if (period.to === null)
			return t("added.search.date.since", { date: shown(period.from) });
		return period.from === period.to
			? shown(period.from)
			: t("added.search.date.period", {
					from: shown(period.from),
					to: shown(period.to),
				});
	});

	function choose() {
		from = period?.from ?? "";
		to = period?.to ?? "";
		open = true;
	}

	function apply(next: Period) {
		period = orderedPeriod(next);
		open = false;
	}
</script>

<div class="flex items-center gap-1" data-slot="period-picker">
	<Button
		variant={period === null ? "secondary" : "default"}
		class="min-w-0"
		aria-haspopup="dialog"
		onclick={choose}
	>
		<CalendarBlankIcon weight="bold" />
		<span class="truncate">{label}</span>
	</Button>
	{#if period !== null}
		<Button
			variant="ghost"
			size="icon"
			aria-label={t("added.search.date.clear")}
			onclick={() => (period = null)}
		>
			<XIcon weight="bold" />
		</Button>
	{/if}
</div>

{#snippet day(
	id: string,
	name: string,
	value: string,
	set: (value: string) => void,
)}
	<label for={id} class="flex min-w-0 flex-1 flex-col gap-1.5 text-sm">
		<span class="px-1 text-muted-foreground">{name}</span>
		<input
			{id}
			type="date"
			{value}
			max={dayOf(new Date())}
			oninput={(event) => set(event.currentTarget.value)}
			class="h-12 w-full min-w-0 appearance-none rounded-2xl bg-secondary px-4 text-base scheme-dark"
		/>
	</label>
{/snippet}

<ResponsiveDialog.Root bind:open>
	<ResponsiveDialog.Content
		class="flex flex-col"
		dialogClass="sm:max-w-md"
		dialogProps={{ showCloseButton: true }}
		data-autofocus
	>
		<ResponsiveDialog.Header class="pb-2">
			<ResponsiveDialog.Title>
				{t("added.search.date.title")}
			</ResponsiveDialog.Title>
		</ResponsiveDialog.Header>
		<ResponsiveDialog.Body
			class="flex flex-col gap-5"
			drawerClass="px-4 pb-4"
		>
			<div class="flex flex-wrap gap-2">
				{#each QUICK as [name, days] (name)}
					<Button
						variant="secondary"
						onclick={() => apply(lastDays(days))}
					>
						{t(name)}
					</Button>
				{/each}
			</div>
			<div class="flex gap-3">
				{@render day(
					`${uid}-from`,
					t("added.search.date.from"),
					from,
					(value) => (from = value),
				)}
				{@render day(
					`${uid}-to`,
					t("added.search.date.to"),
					to,
					(value) => (to = value),
				)}
			</div>
			<Button
				size="lg"
				disabled={from === "" && to === ""}
				onclick={() => apply({ from: from || null, to: to || null })}
			>
				{t("added.search.date.show")}
			</Button>
		</ResponsiveDialog.Body>
	</ResponsiveDialog.Content>
</ResponsiveDialog.Root>
