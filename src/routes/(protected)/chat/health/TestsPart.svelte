<script lang="ts">
	import UsersIcon from "phosphor-svelte/lib/UsersIcon";
	import CaretRightIcon from "phosphor-svelte/lib/CaretRightIcon";

	import InformSheet from "#lib/components/health/InformSheet.svelte";
	import Row from "#lib/components/health/Row.svelte";
	import Rows from "#lib/components/health/Rows.svelte";
	import TestDayEditor from "#lib/components/health/TestDayEditor.svelte";
	import ToldCard from "#lib/components/health/ToldCard.svelte";
	import ToldSheet from "#lib/components/health/ToldSheet.svelte";
	import VaccineEditor from "#lib/components/health/VaccineEditor.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { act } from "#lib/health/act.ts";
	import { contactsOf, foundOn, lastResults } from "#lib/health/contacts.ts";
	import {
		healthItems,
		nextTestDay,
		testDays,
	} from "#lib/health/health.svelte.ts";
	import type {
		TestDay,
		TestResult,
		Vaccine,
		WithId,
	} from "#lib/health/model.ts";
	import {
		testName,
		testNameAt,
		vaccineName,
	} from "#lib/health/names.svelte.ts";
	import { DAY } from "#lib/health/rules.ts";
	import { longDay, shortDay } from "#lib/health/who.svelte.ts";
	import { t } from "#lib/i18n/index.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import { getNow } from "#lib/util/now.ts";

	let { onadd }: { onadd: () => void } = $props();

	const LONGEST = 90 * DAY;
	const now = $derived(getNow());
	const days = $derived(testDays());
	const next = $derived(nextTestDay());
	const found = $derived(
		days
			.filter((day) => day.day > now - LONGEST && foundOn(day).length > 0)
			.map((day) => {
				const contacts = contactsOf({
					test: day,
					meetings: privateHistory.meetings,
				});
				const informed = contacts.filter((one) => one.informed).length;
				return {
					...{ day, informed },
					open: contacts.length - informed,
				};
			}),
	);
	const treated = $derived(
		days.filter(
			({ treatment, waitUntil }) =>
				(treatment !== "" || waitUntil !== null) &&
				(waitUntil ?? 0) > now - DAY,
		),
	);
	const told = $derived(
		healthItems("told")
			.filter(({ done }) => !done)
			.sort((a, b) => b.at - a.at),
	);
	const vaccines = $derived(
		healthItems("vaccine").sort((a, b) =>
			vaccineName(a.vaccine).localeCompare(vaccineName(b.vaccine)),
		),
	);

	let informing = $state<string | null>(null);
	const informed = $derived(days.find(({ id }) => id === informing) ?? null);
	let editing = $state<WithId<TestDay> | null>(null);
	let vaccine = $state<WithId<Vaccine> | null>(null);
	let addingVaccine = $state(false);
	let telling = $state(false);

	const longResult = ({ test, result, load }: TestResult): string => {
		if (load !== "") return load;
		if (test !== "kidneys" || result === "waiting")
			return t(`added.health.test.long.${result}`);
		return t(
			result === "negative"
				? "added.health.test.fine"
				: "added.health.test.notFine",
		);
	};
	const tones = {
		negative: "plain",
		waiting: "waiting",
		positive: "bad",
	} as const;

	/** What stands out by its name, the rest as a number. */
	function tagsOf({ results }: TestDay) {
		const isKidneys = ({ test }: TestResult) => test === "kidneys";
		const good = results.filter(
			(one) => one.result === "negative" && !isKidneys(one),
		);
		return [
			...results
				.filter(({ result }) => result === "positive")
				.map((one) => ({
					tone: "bad" as const,
					text: isKidneys(one)
						? `${testName(one.test)}, ${t("added.health.test.notFine").toLowerCase()}`
						: testNameAt(one.test, one.site),
				})),
			...results
				.filter(({ result }) => result === "waiting")
				.map(({ test, site }) => ({
					tone: "waiting" as const,
					text: t("added.health.tests.waiting", {
						name: testNameAt(test, site),
					}),
				})),
			...(good.length === 1
				? [
						{
							tone: "plain" as const,
							text: t("added.health.tests.isNegative", {
								name: testNameAt(good[0]!.test, good[0]!.site),
							}),
						},
					]
				: good.length > 0
					? [
							{
								tone: "plain" as const,
								text: t("added.health.tests.negative", {
									count: good.length,
								}),
							},
						]
					: []),
			...results
				.filter((one) => isKidneys(one) && one.result === "negative")
				.map(() => ({
					tone: "plain" as const,
					text: t("added.health.tests.fine"),
				})),
		];
	}
	const colors = {
		bad: "bg-red-400/25 text-red-200",
		waiting: "bg-primary/20 text-primary",
		plain: "bg-background",
	};
</script>

{#snippet heading(text: string, add?: () => void)}
	<div class="flex items-center px-1 pt-1">
		<h2 class="flex-1 text-sm font-semibold">{text}</h2>
		{#if add}
			<Button
				variant="link"
				class="-my-2 px-0"
				aria-label="{t('added.health.add')}, {text}"
				onclick={add}
			>
				{t("added.health.add")}
			</Button>
		{/if}
	</div>
{/snippet}

{#each found as { day, open, informed: known } (day.id)}
	<button
		type="button"
		onclick={() => (informing = day.id)}
		class="flex items-center gap-3 rounded-2xl bg-red-400/15 p-4 text-start"
	>
		<span
			class="grid size-11 shrink-0 place-items-center rounded-full bg-background text-red-300"
			aria-hidden="true"
		>
			<UsersIcon weight="fill" class="size-5.5" />
		</span>
		<span class="min-w-0 flex-1">
			<span class="block font-semibold">
				{privateHistory.loaded
					? t("added.health.tests.inform", { count: open })
					: t("added.health.inform.title")}
			</span>
			<span class="text-sm text-muted-foreground">
				{privateHistory.loaded && known > 0
					? t("added.health.tests.informed", { count: known })
					: foundOn(day).map(testName).join(", ")}
			</span>
		</span>
		<CaretRightIcon
			class="size-4 text-muted-foreground rtl:-scale-x-100"
			aria-hidden="true"
		/>
	</button>
{/each}
{#each treated as day (day.id)}
	<article class="rounded-2xl bg-secondary px-4 py-3">
		<h2 class="font-semibold">
			{t("added.health.tests.treatment", {
				name: foundOn(day).map(testName).join(", "),
			})}
		</h2>
		{#if day.treatment !== ""}
			<p class="text-sm text-muted-foreground">{day.treatment}</p>
		{/if}
		{#if day.waitUntil !== null && day.waitUntil > now}
			<p class="font-semibold text-primary">
				{t("added.health.tests.noSex", {
					date: longDay(day.waitUntil),
				})}
			</p>
		{/if}
	</article>
{/each}
{#each told as one (one.id)}
	<ToldCard told={one} />
{/each}

{#if days.length === 0}
	<section class="flex flex-col items-center gap-4 py-8 text-center">
		<h2 class="text-lg font-semibold">{t("added.health.tests.none")}</h2>
		<Button size="lg" onclick={onadd}>
			{t("added.health.test.title")}
		</Button>
	</section>
{:else}
	{#if next !== null}
		<Rows>
			<Row label={t("added.health.tests.next")} value={longDay(next)} />
		</Rows>
	{/if}
	{@render heading(t("added.health.tests.last"))}
	<Rows label={t("added.health.tests.last")}>
		{#each lastResults(days) as { test, result, load, day } (test)}
			<Row
				label={testName(test)}
				value={longResult({ test, result, load, site: null })}
				tone={tones[result]}
			>
				{#snippet end()}
					<span
						class="min-w-15 text-end text-sm text-muted-foreground"
					>
						{shortDay(day)}
					</span>
				{/snippet}
			</Row>
		{/each}
	</Rows>
	{@render heading(t("added.health.tests.days"), onadd)}
	{#each days as day (day.id)}
		<button
			type="button"
			onclick={() => (editing = day)}
			class="flex flex-col gap-2.5 rounded-2xl bg-secondary px-4 py-3 text-start"
		>
			<span class="flex w-full items-center">
				<span class="flex-1 font-semibold">{longDay(day.day)}</span>
				<CaretRightIcon
					class="size-4 text-muted-foreground rtl:-scale-x-100"
					aria-hidden="true"
				/>
			</span>
			<span class="flex flex-wrap gap-1.5">
				{#each tagsOf(day) as { tone, text } (text)}
					<span
						class={[
							"rounded-full px-3 py-1 text-sm font-medium",
							colors[tone],
						]}
					>
						{text}
					</span>
				{/each}
			</span>
		</button>
	{/each}
{/if}

{@render heading(
	t("added.health.tests.vaccines"),
	() => (addingVaccine = true),
)}
{#if vaccines.length > 0}
	<Rows label={t("added.health.tests.vaccines")}>
		{#each vaccines as one (one.id)}
			{@const last = one.doses.at(-1)}
			<Row
				label={vaccineName(one.vaccine)}
				value={one.next !== null
					? t("added.health.vaccine.nextOn", {
							date: longDay(one.next),
						})
					: last === undefined
						? ""
						: longDay(last)}
				onclick={() => (vaccine = one)}
			/>
		{/each}
	</Rows>
{/if}

<Button
	variant="ghost"
	class="self-center text-muted-foreground"
	onclick={() => {
		if (privateHistory.loaded) telling = true;
		else
			act(
				privateHistory
					.show({ marks: false })
					.then(() => (telling = true)),
			);
	}}
>
	{t("added.health.told.add")}
</Button>

{#if informed !== null}
	<InformSheet
		test={informed}
		bind:open={
			() => informing !== null,
			(open) => {
				if (!open) informing = null;
			}
		}
	/>
{/if}
{#if editing !== null}
	{#key editing.id}
		<TestDayEditor
			test={editing}
			bind:open={
				() => editing !== null,
				(open) => {
					if (!open) editing = null;
				}
			}
		/>
	{/key}
{/if}
{#if vaccine !== null}
	{#key vaccine.id}
		<VaccineEditor
			{vaccine}
			bind:open={
				() => vaccine !== null,
				(open) => {
					if (!open) vaccine = null;
				}
			}
		/>
	{/key}
{/if}
<VaccineEditor vaccine={null} bind:open={addingVaccine} />
<ToldSheet bind:open={telling} />
