<script lang="ts">
	import CalendarCheckIcon from "phosphor-svelte/lib/CalendarCheckIcon";
	import ForkKnifeIcon from "phosphor-svelte/lib/ForkKnifeIcon";
	import PillIcon from "phosphor-svelte/lib/PillIcon";
	import PintGlassIcon from "phosphor-svelte/lib/PintGlassIcon";
	import SunIcon from "phosphor-svelte/lib/SunIcon";
	import ProhibitIcon from "phosphor-svelte/lib/ProhibitIcon";

	import AssistantCard from "#lib/components/health/bottoming/AssistantCard.svelte";
	import HealthSheet from "#lib/components/health/HealthSheet.svelte";
	import MedicineEditor from "#lib/components/health/MedicineEditor.svelte";
	import Row from "#lib/components/health/Row.svelte";
	import Rows from "#lib/components/health/Rows.svelte";
	import TimeRow from "#lib/components/health/TimeRow.svelte";
	import Warning from "#lib/components/health/Warning.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { act } from "#lib/health/act.ts";
	import { minutesNow } from "#lib/health/days.ts";
	import { type DueDose, startOfDay } from "#lib/health/doses.ts";
	import {
		answerDose,
		boosterClash,
		changeHealth,
		healthItems,
		healthTab,
		isLow,
		leftOf,
		medicineById,
		medicineFor,
		medicines,
		moveDose,
		nextTestDay,
		openDoxy,
		ownHealthSettings,
		pepHint,
		preps,
		plannedMeets,
		saveHealth,
		takeNow,
		toTake,
		updateHealthSettings,
		waitUntil,
	} from "#lib/health/health.svelte.ts";
	import { BEFORE_MEET, DOXY, HELPER } from "#lib/health/notices.ts";
	import { nextErectionHelper } from "#lib/health/doses.ts";
	import type { Medicine, Prep, WithId } from "#lib/health/model.ts";
	import { DOXY_WINDOW, HOUR, onDemandStart } from "#lib/health/rules.ts";
	import { longDay, names, whoSince } from "#lib/health/who.svelte.ts";
	import {
		formatClockTime,
		formatDate,
		formatInteger,
		formatRelativeTime,
	} from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import { getNow } from "#lib/util/now.ts";

	let { onadd }: { onadd: () => void } = $props();

	const MINUTE = 60_000;
	const now = $derived(getNow());
	const settings = $derived(ownHealthSettings());
	const due = $derived(toTake(now));
	const doxy = $derived(openDoxy(now));
	const hoursLeft = $derived(
		doxy === null
			? 0
			: Math.max(1, Math.floor((doxy.clock.until - now) / HOUR)),
	);
	const who = names();
	const all = $derived(medicines());

	const ready = $derived(preps(now).slice(0, 3));
	const taken = (id: string) =>
		healthItems("dose").some((dose) => dose.id === id);
	const meets = $derived(
		plannedMeets(now).flatMap((meet) => {
			const plan = privateHistory.plans.find(({ id }) => id === meet.id);
			const with_ = who(plan?.people ?? []);
			const prep =
				meet.prep === null || taken(`${BEFORE_MEET}${meet.id}`)
					? null
					: medicineById(meet.prep);
			const helper =
				meet.helper === null ||
				taken(`${HELPER}${meet.id}`) ||
				// The assistant has it among its steps.
				ready.some(({ plan }) => plan === meet.id)
					? null
					: medicineById(meet.helper);
			return prep === null && helper === null
				? []
				: [{ ...meet, prep, helper, who: with_ }];
		}),
	);
	const withWhom = ({ plan }: Prep): string =>
		who(privateHistory.plans.find(({ id }) => id === plan)?.people ?? []);
	const test = $derived(nextTestDay());
	const wait = $derived(waitUntil(now));

	const dayAndTime = (at: number) =>
		startOfDay(at) === startOfDay(now)
			? formatClockTime(at)
			: `${formatDate({ date: at, preset: "weekdayMonthDay" })}, ${formatClockTime(at)}`;

	let moving = $state<DueDose | null>(null);
	let movedTo = $state(0);
	function move(dose: DueDose) {
		moving = dose;
		movedTo = Math.min(
			23 * 60 + 59,
			minutesNow(Math.max(now, dose.at)) + 60,
		);
	}
	// "Later today" on a notification opened the app for this.
	$effect(() => {
		const wanted = healthTab.moving;
		if (wanted === null) return;
		healthTab.moving = null;
		const dose = due.find(({ id }) => id === wanted);
		if (dose) move(dose);
	});

	let editing = $state<WithId<Medicine> | null>(null);

	/** Without the Meets tab, or for what he does not want to log. */
	const startDoxy = () =>
		act(saveHealth({ kind: "sex", at: Date.now(), meet: null }));

	const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
	const otherZone = $derived(
		settings.zone !== null &&
			settings.zone !== zone &&
			all.some(({ times }) => times.length > 0),
	);
	$effect(() => {
		if (settings.zone === null) act(updateHealthSettings({ zone }));
	});
	/** How many minutes later it is here than there. */
	function shift(): number {
		const at = new Date();
		const there = new Date(
			at.toLocaleString("en-US", { timeZone: settings.zone ?? zone }),
		);
		const here = new Date(at.toLocaleString("en-US", { timeZone: zone }));
		return Math.round((here.getTime() - there.getTime()) / MINUTE);
	}
	function keepHours() {
		const later = shift();
		act(
			changeHealth(
				all
					.filter(({ times }) => times.length > 0)
					.map(({ id, ...item }) => ({
						id,
						item: {
							...item,
							times: item.times.map(
								(time) => (time + later + 1440) % 1440,
							),
						},
					})),
			).then(() => updateHealthSettings({ zone })),
		);
	}
</script>

{#snippet heading(text: string)}
	<h2 class="px-1 pt-1 text-sm font-semibold">{text}</h2>
{/snippet}

{#snippet icon()}
	<span
		class="grid size-11 shrink-0 place-items-center rounded-full bg-background text-primary"
		aria-hidden="true"
	>
		<PillIcon weight="fill" class="size-5.5" />
	</span>
{/snippet}

{#if otherZone}
	<section class="flex flex-col gap-3 rounded-2xl bg-secondary p-4">
		<h2 class="font-semibold">{t("added.health.today.zone")}</h2>
		<div class="flex gap-2">
			<Button class="flex-1" onclick={keepHours}>
				{t("added.health.today.zoneKeep")}
			</Button>
			<Button
				variant="ghost"
				class="flex-1 bg-background"
				onclick={() => act(updateHealthSettings({ zone }))}
			>
				{t("added.health.today.zoneMove")}
			</Button>
		</div>
	</section>
{/if}
{#if pepHint(now)}
	<Warning text={t("added.health.warn.pep")} />
{/if}
{#if boosterClash()}
	<Warning
		text={t("added.health.warn.booster", {
			name: medicineFor("erection")?.name ?? "",
		})}
	/>
{/if}

{#each ready as prep (prep.id)}
	<AssistantCard {prep} {now} who={withWhom(prep)} />
{/each}

{#each due as dose (dose.id)}
	<article
		aria-label={dose.medicine.name}
		class="flex flex-col gap-3 rounded-2xl bg-secondary p-4"
	>
		<div class="flex items-center gap-3">
			{@render icon()}
			<div class="flex min-w-0 flex-1 flex-col">
				<h2 class="text-lg font-semibold">{dose.medicine.name}</h2>
				<p class="text-sm text-muted-foreground">
					{dayAndTime(dose.at)}{dose.pills > 1
						? `, ${t("added.health.today.pillCount", { count: dose.pills })}`
						: ""}
				</p>
			</div>
			{#if leftOf(dose.medicine) !== null}
				<span class="text-sm text-muted-foreground">
					{t("added.health.today.left", {
						count: leftOf(dose.medicine) ?? 0,
					})}
				</span>
			{/if}
		</div>
		<Button size="lg" onclick={() => act(answerDose(dose.id, "taken"))}>
			{t("added.health.taken")}
		</Button>
		<div class="flex gap-2">
			{#if dose.at <= now + MINUTE}
				<Button
					variant="ghost"
					class="flex-1 bg-background"
					onclick={() =>
						act(
							moveDose(
								dose,
								Date.now() + settings.snoozeMinutes * MINUTE,
							),
						)}
				>
					{t("added.health.today.snooze")}
				</Button>
			{/if}
			{#if dose.medicine.use !== "prepOnDemand"}
				<Button
					variant="ghost"
					class="flex-1 bg-background"
					onclick={() => move(dose)}
				>
					{t("added.health.later")}
				</Button>
			{/if}
			<Button
				variant="ghost"
				class="flex-1 bg-background"
				onclick={() => act(answerDose(dose.id, "skip"))}
			>
				{t("added.health.skip")}
			</Button>
		</div>
	</article>
{/each}

{#if doxy !== null}
	{@const { medicine, clock } = doxy}
	{@const them = who(whoSince(clock.since))}
	<article
		aria-label={medicine.name}
		class="flex flex-col gap-3.5 rounded-2xl bg-primary/15 p-4"
	>
		<div class="flex items-center gap-3">
			{@render icon()}
			<div class="flex min-w-0 flex-1 flex-col">
				<h2 class="text-lg font-semibold">{medicine.name}</h2>
				<p class="truncate text-sm text-muted-foreground">
					{[
						them,
						formatRelativeTime({
							date: clock.since,
							baseDate: Math.max(now, clock.since),
						}),
					]
						.filter(Boolean)
						.join(", ")}
				</p>
			</div>
			<p class="flex flex-col text-end">
				<span class="text-2xl font-semibold text-primary">
					{t("added.health.doxy.left", { count: hoursLeft })}
				</span>
				<span class="text-xs text-muted-foreground">
					{t("added.health.doxy.until", {
						time: `${formatDate({ date: clock.until, preset: "weekdayMonthDay" })}, ${formatClockTime(clock.until)}`,
					})}
				</span>
			</p>
		</div>
		<div
			role="progressbar"
			aria-label={t("added.health.doxy.left", { count: hoursLeft })}
			aria-valuemin={0}
			aria-valuemax={72}
			aria-valuenow={hoursLeft}
			class="h-2 overflow-hidden rounded-full bg-background"
		>
			<div
				class="h-full bg-primary"
				style:width="{((clock.until - now) / DOXY_WINDOW) * 100}%"
			></div>
		</div>
		<ul class="flex text-center text-xs text-muted-foreground">
			{#each [{ Icon: ForkKnifeIcon, text: t("added.health.doxy.food") }, { Icon: PintGlassIcon, text: t("added.health.doxy.glass") }, { Icon: ProhibitIcon, text: t("added.health.doxy.dairy") }, { Icon: SunIcon, text: t("added.health.doxy.sun") }] as { Icon, text } (text)}
				<li class="flex flex-1 flex-col items-center gap-1">
					<Icon class="size-5.5 text-primary" aria-hidden="true" />
					{text}
				</li>
			{/each}
		</ul>
		{#if clock.notBefore !== null && clock.notBefore > now}
			<p class="font-semibold text-primary" role="status">
				{t("added.health.doxy.notBefore", {
					time: dayAndTime(clock.notBefore),
				})}
			</p>
		{/if}
		<div class="flex gap-2">
			<Button
				size="lg"
				class="flex-1"
				disabled={clock.notBefore !== null && clock.notBefore > now}
				onclick={() =>
					act(answerDose(`${DOXY}${clock.since}`, "taken"))}
			>
				{t("added.health.taken")}
			</Button>
			<Button
				variant="ghost"
				size="lg"
				class="flex-1 bg-background"
				onclick={() => act(answerDose(`${DOXY}${clock.since}`, "skip"))}
			>
				{t("added.health.notNeeded")}
			</Button>
		</div>
	</article>
{/if}

{#if all.length === 0 && ready.length === 0}
	<section class="flex flex-col items-center gap-4 py-10 text-center">
		<h2 class="text-lg font-semibold">{t("added.health.today.none")}</h2>
		<Button size="lg" onclick={onadd}>
			{t("added.health.today.addMedicine")}
		</Button>
	</section>
{:else if all.length > 0 && due.length === 0 && doxy === null && ready.length === 0}
	<p
		class="rounded-2xl bg-secondary p-4 text-center font-semibold"
		role="status"
	>
		{t("added.health.today.done")}
	</p>
{/if}

{#if meets.length > 0 || test !== null || wait !== null}
	{@render heading(t("added.health.today.next"))}
	{#if wait !== null}
		<Warning text={t("added.health.warn.wait", { date: longDay(wait) })} />
	{/if}
	{#each meets as { id, at, prep, helper, who: them } (id)}
		{#if prep !== null}
			{@const { from, to } = onDemandStart(at)}
			<article
				aria-label={prep.name}
				class="flex flex-col gap-3 rounded-2xl bg-secondary p-4"
			>
				<div class="flex items-center gap-3">
					{@render icon()}
					<div class="min-w-0 flex-1">
						<h3 class="font-semibold">
							{prep.name}, {t("added.health.plan.first")}
						</h3>
						<p class="text-sm text-muted-foreground">
							{t("added.health.plan.window", {
								from: dayAndTime(from),
								to: dayAndTime(to),
							})}{them ? `, ${them}` : ""}
						</p>
					</div>
				</div>
				{#if now >= from}
					<div class="flex gap-2">
						<Button
							class="flex-1"
							onclick={() =>
								act(answerDose(`${BEFORE_MEET}${id}`, "taken"))}
						>
							{t("added.health.taken")}
						</Button>
						<Button
							variant="ghost"
							class="flex-1 bg-background"
							onclick={() =>
								act(answerDose(`${BEFORE_MEET}${id}`, "skip"))}
						>
							{t("added.health.skip")}
						</Button>
					</div>
				{/if}
			</article>
		{/if}
		{#if helper !== null}
			<article
				aria-label={helper.name}
				class="flex items-center gap-3 rounded-2xl bg-secondary p-4"
			>
				{@render icon()}
				<div class="min-w-0 flex-1">
					<h3 class="font-semibold">{helper.name}</h3>
					<p class="text-sm text-muted-foreground">
						{dayAndTime(at - settings.helperHours * HOUR)}{them
							? `, ${them}`
							: ""}
					</p>
				</div>
			</article>
		{/if}
	{/each}
	{#if test !== null}
		<article class="flex items-center gap-3 rounded-2xl bg-secondary p-4">
			<span
				class="grid size-11 shrink-0 place-items-center rounded-full bg-background text-primary"
				aria-hidden="true"
			>
				<CalendarCheckIcon class="size-5.5" />
			</span>
			<div class="min-w-0 flex-1">
				<h3 class="font-semibold">{t("added.health.today.test")}</h3>
				<p class="text-sm text-muted-foreground">{longDay(test)}</p>
			</div>
			<span class="text-sm text-muted-foreground">
				{formatRelativeTime({ date: test, baseDate: now })}
			</span>
		</article>
	{/if}
{/if}

{#if all.length > 0}
	{@render heading(t("added.health.today.pills"))}
	<Rows label={t("added.health.today.pills")}>
		{#each all as medicine (medicine.id)}
			{@const left = leftOf(medicine)}
			<Row
				label={medicine.name}
				value={left === null
					? ""
					: medicine.pills > 1 && medicine.use === "doxy"
						? t("added.health.today.doses", {
								count: Math.floor(left / medicine.pills),
							})
						: formatInteger(left)}
				tone={isLow(medicine) ? "bad" : "plain"}
				onclick={() => (editing = medicine)}
			/>
		{/each}
	</Rows>
	{#each all.filter(({ use, paused }) => use === "erection" && !paused) as helper (helper.id)}
		{@const next = nextErectionHelper(healthItems("dose"), helper.id)}
		<section class="flex flex-col gap-3 rounded-2xl bg-secondary p-4">
			<div class="flex items-center gap-3">
				<h3 class="min-w-0 flex-1 font-semibold">{helper.name}</h3>
				<Button
					variant="ghost"
					class="bg-background"
					disabled={next !== null && next > now}
					onclick={() => act(takeNow(helper))}
				>
					{t("added.health.today.takeNow")}
				</Button>
			</div>
			{#if next !== null && next > now}
				<p class="text-sm font-semibold text-primary" role="status">
					{t("added.health.today.helperNext", {
						time: dayAndTime(next),
					})}
				</p>
			{/if}
		</section>
		<Warning text={t("added.health.warn.poppers", { name: helper.name })} />
	{/each}
	{#if medicineFor("doxy") !== null && doxy === null}
		<Button
			variant="ghost"
			class="self-center text-muted-foreground"
			onclick={startDoxy}
		>
			{t("added.health.today.bareback")}
		</Button>
	{/if}
{/if}

<HealthSheet
	bind:open={() => moving !== null, (open) => (moving = open ? moving : null)}
	title={t("added.health.today.moveTo")}
	onsave={async () => {
		if (moving === null) return;
		const to = new Date(startOfDay(Date.now())).setMinutes(movedTo);
		await moveDose(moving, to);
	}}
>
	<Rows>
		<TimeRow
			label={moving?.medicine.name ?? ""}
			minutes={movedTo}
			onChange={(minutes) => (movedTo = minutes)}
		/>
	</Rows>
</HealthSheet>
{#if editing !== null}
	{#key editing.id}
		<MedicineEditor
			medicine={editing}
			bind:open={
				() => editing !== null,
				(open) => {
					if (!open) editing = null;
				}
			}
		/>
	{/key}
{/if}
