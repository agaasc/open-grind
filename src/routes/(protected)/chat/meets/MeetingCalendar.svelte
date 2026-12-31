<script lang="ts">
	import CaretLeftIcon from "phosphor-svelte/lib/CaretLeftIcon";
	import CaretRightIcon from "phosphor-svelte/lib/CaretRightIcon";

	import ChoiceChips from "#lib/components/private-history/ChoiceChips.svelte";
	import MeetingEditor from "#lib/components/private-history/MeetingEditor.svelte";
	import StayRow from "#lib/components/private-history/StayRow.svelte";
	import MeetingRow from "#lib/components/private-history/MeetingRow.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { formatDate, formatInteger } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import { loggedIn, stays } from "#lib/meets/stay.svelte.ts";
	import { daysOf, stayOf } from "#lib/meets/stays.ts";
	import { getFormatLocales } from "#lib/i18n/locale-state.svelte.ts";
	import {
		dayKey,
		meetingsByDay,
		monthOf,
		monthWeeks,
		shiftMonth,
		startOnDay,
	} from "#lib/private-history/calendar.ts";
	import { kindNames } from "#lib/private-history/describe.ts";
	import {
		type Meeting,
		type MeetingKind,
		meetingKinds,
	} from "#lib/private-history/model.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";

	/** The day and the list beside the month, each with a scroll of its own. */
	let { wide = false }: { wide?: boolean } = $props();

	const today = new Date();

	let shown = $state.raw(monthOf(today));
	let chosen = $state.raw(today);
	let editing = $state(false);
	let edited = $state.raw<Meeting | null>(null);

	// Any full week will do: 5 January 2026 is a Monday.
	const weekdayName = new Intl.DateTimeFormat(getFormatLocales().dates, {
		weekday: "short",
	});
	const weekdays = Array.from({ length: 7 }, (_, day) =>
		weekdayName.format(new Date(2026, 0, 5 + day)),
	);
	const weeks = $derived(monthWeeks(shown));
	let type = $state<MeetingKind | "all">("all");
	/** Newest first. */
	const meetings = $derived(
		privateHistory.meetings.filter(
			(meeting) => type === "all" || meeting.what.includes(type),
		),
	);
	const PAGE = 30;
	let listed = $state(PAGE);
	const byDay = $derived(meetingsByDay(meetings));
	const onDay = $derived((byDay.get(dayKey(chosen)) ?? []).toReversed());
	const withStays = $derived(stays());
	const staysOn = $derived(
		withStays.filter((stay) =>
			daysOf(stay).some((day) => dayKey(day) === dayKey(chosen)),
		),
	);
	/** Which days belong together, and where that begins and ends. */
	const band = $derived(
		new Map(
			withStays.flatMap((stay) =>
				daysOf(stay).map((day, index, days) => [
					dayKey(day),
					{ first: index === 0, last: index === days.length - 1 },
				]),
			),
		),
	);
	/** Several days with someone are one of them. */
	const inMonth = $derived(
		new Set(
			weeks
				.flat()
				.flatMap((day) =>
					day === null ? [] : (byDay.get(dayKey(day)) ?? []),
				)
				.map((one) => (stayOf(one, withStays) ?? one).id),
		).size,
	);

	function move(by: number) {
		shown = shiftMonth(shown, by);
		// The last meeting of the month is the day one looks for.
		const days = weeks.flat().filter((day) => day !== null);
		chosen =
			days.findLast((day) => byDay.has(dayKey(day))) ??
			new Date(shown.year, shown.month, 1);
	}

	function edit(meeting: Meeting | null) {
		edited = meeting;
		editing = true;
	}
</script>

{#snippet month()}
	<ChoiceChips
		label={t("added.private.type.title")}
		options={[
			{ value: "all" as const, name: t("added.private.people.all") },
			...meetingKinds.map((value) => ({
				value,
				name: t(kindNames[value]),
			})),
		]}
		selected={[type]}
		onToggle={(value) => {
			type = value;
			listed = PAGE;
		}}
	/>
	<div class="flex items-center justify-between">
		<Button
			variant="ghost"
			size="icon-lg"
			aria-label={t("added.private.calendar.previous")}
			onclick={() => move(-1)}
		>
			<CaretLeftIcon weight="bold" class="size-5" />
		</Button>
		<h2 class="text-lg font-semibold" aria-live="polite">
			{formatDate({
				date: new Date(shown.year, shown.month, 1),
				preset: "monthYear",
			})}
		</h2>
		<Button
			variant="ghost"
			size="icon-lg"
			aria-label={t("added.private.calendar.next")}
			onclick={() => move(1)}
		>
			<CaretRightIcon weight="bold" class="size-5" />
		</Button>
	</div>
	<div class="flex flex-col gap-1" data-slot="meeting-calendar">
		<div
			aria-hidden="true"
			class="grid grid-cols-7 gap-1 text-center text-xs text-muted-foreground"
		>
			{#each weekdays as day (day)}
				<span>{day}</span>
			{/each}
		</div>
		{#each weeks as week, index (index)}
			<div class="grid grid-cols-7 gap-1">
				{#each week as day, column (column)}
					{#if day === null}
						<span></span>
					{:else}
						{@const together = band.get(dayKey(day))}
						{@const count = byDay.get(dayKey(day))?.length ?? 0}
						{@const date = formatDate({
							date: day,
							preset: "dayMonthYear",
						})}
						<button
							type="button"
							aria-label={count > 0
								? `${date}, ${t("added.private.people.meetings", { count })}`
								: date}
							aria-pressed={dayKey(day) === dayKey(chosen)}
							class={[
								"relative flex items-center justify-center aria-pressed:ring-2 aria-pressed:ring-foreground",
								wide
									? "h-20 rounded-3xl text-lg"
									: "h-11 rounded-xl text-sm",
								together !== undefined && [
									"before:absolute before:inset-y-0 before:-z-1 before:bg-primary/20",
									together.first
										? "before:start-0 before:rounded-s-3xl"
										: "before:-start-1",
									together.last
										? "before:end-0 before:rounded-e-3xl"
										: "before:end-0",
									"z-0",
								],
								{
									"bg-primary font-semibold text-primary-foreground":
										count > 0,
									"text-primary":
										count === 0 &&
										dayKey(day) === dayKey(today),
								},
							]}
							onclick={() => (chosen = day)}
						>
							{formatInteger(day.getDate())}
							{#if count > 1}
								<span
									aria-hidden="true"
									class="absolute end-1 top-0.5 text-[0.625rem]"
								>
									{formatInteger(count)}
								</span>
							{/if}
						</button>
					{/if}
				{/each}
			</div>
		{/each}
	</div>
	<p class="text-sm text-muted-foreground">
		{t("added.private.calendar.month", { count: inMonth })}
	</p>
{/snippet}
{#snippet days()}
	<section class="flex shrink-0 flex-col rounded-2xl border px-4 py-3">
		<h3 class="font-semibold">
			{formatDate({ date: chosen, preset: "dayMonthYear" })}
		</h3>
		{#each staysOn as stay (stay.id)}
			<div class="border-b last:border-b-0">
				<StayRow {stay} sessions={loggedIn(stay)} named />
			</div>
		{/each}
		{#each onDay as meeting (meeting.id)}
			<div class="border-b last:border-b-0">
				<MeetingRow {meeting} onclick={() => edit(meeting)} />
			</div>
		{:else}
			{#if staysOn.length === 0}
				<p class="py-3 text-sm text-muted-foreground">
					{t("added.private.calendar.none")}
				</p>
			{/if}
		{/each}
	</section>
	<Button size="lg" onclick={() => edit(null)}>
		{t("added.private.calendar.add")}
	</Button>
	{#if meetings.length > 0}
		<section
			class="flex shrink-0 flex-col rounded-2xl border px-4 py-3"
			data-slot="all-meetings"
		>
			<h3 class="font-semibold">
				{t("added.private.type.list", {
					total: formatInteger(meetings.length),
				})}
			</h3>
			{#each meetings.slice(0, listed) as meeting (meeting.id)}
				<div class="border-b last:border-b-0">
					<span class="block pt-3 text-xs text-muted-foreground">
						{formatDate({
							date: meeting.at,
							preset: "dayMonthYear",
						})}
					</span>
					<MeetingRow {meeting} onclick={() => edit(meeting)} />
				</div>
			{/each}
			{#if meetings.length > listed}
				<Button variant="ghost" onclick={() => (listed += PAGE)}>
					{t("added.oldChats.more")}
				</Button>
			{/if}
		</section>
	{/if}
{/snippet}

{#if wide}
	<div class="flex min-h-0 flex-1" data-slot="wide-calendar">
		<div
			class="flex min-w-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain border-e px-6 py-6"
		>
			{@render month()}
		</div>
		<div
			class="flex w-100 shrink-0 flex-col gap-4 overflow-y-auto overscroll-contain px-5 py-6"
		>
			{@render days()}
		</div>
	</div>
{:else}
	<div class="flex flex-col gap-4">
		{@render month()}
		{@render days()}
	</div>
{/if}
<MeetingEditor
	meeting={edited}
	startAt={startOnDay(chosen)}
	bind:open={editing}
/>
