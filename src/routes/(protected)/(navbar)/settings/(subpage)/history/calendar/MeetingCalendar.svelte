<script lang="ts">
	import CaretLeftIcon from "phosphor-svelte/lib/CaretLeftIcon";
	import CaretRightIcon from "phosphor-svelte/lib/CaretRightIcon";

	import ChoiceChips from "#lib/components/private-history/ChoiceChips.svelte";
	import MeetingEditor from "#lib/components/private-history/MeetingEditor.svelte";
	import MeetingRow from "#lib/components/private-history/MeetingRow.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { formatDate, formatInteger } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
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
	const inMonth = $derived(
		weeks
			.flat()
			.reduce(
				(sum, day) =>
					sum +
					(day === null ? 0 : (byDay.get(dayKey(day))?.length ?? 0)),
				0,
			),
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

<div class="flex flex-col gap-4">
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
								"relative flex h-11 items-center justify-center rounded-xl text-sm aria-pressed:ring-2 aria-pressed:ring-foreground",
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
	<section class="flex flex-col rounded-2xl border px-4 py-3">
		<h3 class="font-semibold">
			{formatDate({ date: chosen, preset: "dayMonthYear" })}
		</h3>
		{#each onDay as meeting (meeting.id)}
			<div class="border-b last:border-b-0">
				<MeetingRow {meeting} onclick={() => edit(meeting)} />
			</div>
		{:else}
			<p class="py-3 text-sm text-muted-foreground">
				{t("added.private.calendar.none")}
			</p>
		{/each}
	</section>
	<Button size="lg" onclick={() => edit(null)}>
		{t("added.private.calendar.add")}
	</Button>
	{#if meetings.length > 0}
		<section
			class="flex flex-col rounded-2xl border px-4 py-3"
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
</div>
<MeetingEditor
	meeting={edited}
	startAt={startOnDay(chosen)}
	bind:open={editing}
/>
