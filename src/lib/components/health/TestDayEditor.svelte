<script lang="ts">
	import { untrack } from "svelte";

	import TextField from "#lib/components/fields/TextField.svelte";
	import ChoiceChips from "#lib/components/private-history/ChoiceChips.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { Input } from "#lib/components/ui/input/index.ts";
	import { noon } from "#lib/health/days.ts";
	import {
		medicineFor,
		removeHealth,
		saveHealth,
	} from "#lib/health/health.svelte.ts";
	import {
		hasSites,
		type TestDay,
		testNames,
		type TestResult,
		testSites,
		type WithId,
	} from "#lib/health/model.ts";
	import { testName, testNameAt } from "#lib/health/names.svelte.ts";
	import { t } from "#lib/i18n/index.ts";
	import AskDelete from "./AskDelete.svelte";
	import DateRow from "./DateRow.svelte";
	import HealthSheet from "./HealthSheet.svelte";
	import NumberRow from "./NumberRow.svelte";
	import OwnChips from "./OwnChips.svelte";
	import Rows from "./Rows.svelte";

	const RESULTS = ["waiting", "negative", "positive"] as const;
	const STAGES = ["primary", "secondary", "latent"] as const;
	const MAX_TREATMENT = 60;

	let {
		test,
		open = $bindable(),
	}: {
		/** Null to add one. */
		test: WithId<TestDay> | null;
		open: boolean;
	} = $props();

	function begin(): TestDay {
		if (test !== null) {
			const { id: _, ...draft } = test;
			return draft;
		}
		return {
			...{ kind: "testDay", day: noon(Date.now()), results: [] },
			...{ stage: null, symptomDays: 0, treatment: "" },
			...{ waitUntil: null, informed: [] },
		};
	}
	let draft = $state.raw<TestDay>(untrack(begin));
	let asking = $state(false);
	$effect(() => {
		if (!open) return;
		untrack(() => {
			draft = begin();
			asking = false;
		});
	});
	const change = (part: Partial<TestDay>) => (draft = { ...draft, ...part });

	const tested = $derived([
		...new Set(draft.results.map(({ test }) => test)),
	]);
	const order = (results: TestResult[]) => {
		const place = ({ test, site }: TestResult) => {
			const at = (testNames as readonly string[]).indexOf(test);
			return (
				(at < 0 ? testNames.length : at) * 10 +
				(site === null ? 0 : testSites.indexOf(site))
			);
		};
		return [...results].sort((a, b) => place(a) - place(b));
	};
	const blank = (
		name: string,
		site: TestResult["site"] = null,
	): TestResult => ({ test: name, site, result: "waiting", load: "" });

	function toggleTest(name: string) {
		const without = draft.results.filter(({ test }) => test !== name);
		const added = hasSites(name)
			? testSites.map((site) => blank(name, site))
			: [blank(name)];
		change({
			results: tested.includes(name)
				? without
				: order([...without, ...added]),
		});
	}
	function toggleSite(name: string, site: NonNullable<TestResult["site"]>) {
		const has = draft.results.some(
			(one) => one.test === name && one.site === site,
		);
		change({
			results: has
				? draft.results.filter(
						(one) => one.test !== name || one.site !== site,
					)
				: order([...draft.results, blank(name, site)]),
		});
	}
	const set = (index: number, part: Partial<TestResult>) =>
		change({
			results: draft.results.map((one, at) =>
				at === index ? { ...one, ...part } : one,
			),
		});
	const words = (name: string, result: (typeof RESULTS)[number]) =>
		name !== "kidneys" || result === "waiting"
			? t(`added.health.test.result.${result}`)
			: t(
					result === "negative"
						? "added.health.test.fine"
						: "added.health.test.notFine",
				);
	const isFound = $derived(
		draft.results.some(
			({ test, result }) => result === "positive" && test !== "kidneys",
		),
	);
	const hasSyphilis = $derived(
		draft.results.some(
			({ test, result }) => result === "positive" && test === "syphilis",
		),
	);
	const isTreated = $derived(medicineFor("hiv") !== null);
</script>

<HealthSheet
	bind:open
	title={t("added.health.test.title")}
	canSave={draft.results.length > 0}
	onsave={() =>
		saveHealth({ ...draft, treatment: draft.treatment.trim() }, test?.id)}
	removeLabel={t("added.health.test.delete")}
	onremove={test === null ? undefined : () => (asking = true)}
>
	<Rows>
		<DateRow
			label={t("added.health.test.day")}
			value={draft.day}
			max={Date.now()}
			onChange={(day) => {
				if (day !== null) change({ day });
			}}
		/>
	</Rows>
	<section class="flex flex-col gap-2.5">
		<h3 class="px-1 text-sm font-semibold">
			{t("added.health.test.tested")}
		</h3>
		<OwnChips
			label={t("added.health.test.tested")}
			kind="ownTest"
			options={testNames.map((value) => ({
				value,
				name: testName(value),
			}))}
			selected={tested}
			onToggle={toggleTest}
		/>
		{#if tested.some(hasSites)}
			<Rows>
				{#each tested.filter(hasSites) as name (name)}
					<div
						role="group"
						aria-label={testName(name)}
						class="flex min-h-13 items-center gap-1.5"
					>
						<span class="min-w-0 flex-1 truncate font-medium">
							{testName(name)}
						</span>
						{#each testSites as site (site)}
							<button
								type="button"
								aria-pressed={draft.results.some(
									(one) =>
										one.test === name && one.site === site,
								)}
								onclick={() => toggleSite(name, site)}
								class="min-h-10 rounded-full bg-background px-3.5 text-sm font-semibold aria-pressed:bg-primary aria-pressed:text-primary-foreground"
							>
								{t(`added.health.test.site.${site}`)}
							</button>
						{/each}
					</div>
				{/each}
			</Rows>
		{/if}
	</section>
	{#if draft.results.length > 0}
		<section class="flex flex-col gap-2.5">
			<div class="flex items-center px-1">
				<h3 class="flex-1 text-sm font-semibold">
					{t("added.health.test.results")}
				</h3>
				<Button
					variant="link"
					class="-my-2 px-0"
					onclick={() =>
						change({
							results: draft.results.map((one) => ({
								...one,
								result: "negative",
							})),
						})}
				>
					{t("added.health.test.allNegative")}
				</Button>
			</div>
			<Rows>
				{#each draft.results as { test: name, site, result, load }, index (`${name} ${site}`)}
					<div
						role="group"
						aria-label={testNameAt(name, site)}
						class="flex min-h-13 items-center gap-1.5"
					>
						<span class="min-w-0 flex-1 leading-tight font-medium">
							{testNameAt(name, site)}
						</span>
						{#each RESULTS as one (one)}
							<button
								type="button"
								aria-pressed={result === one}
								onclick={() => set(index, { result: one })}
								class={[
									"min-h-10 rounded-full bg-background px-3 text-sm font-semibold",
									one === "waiting" &&
										"aria-pressed:bg-primary/25 aria-pressed:text-primary",
									one === "negative" &&
										"aria-pressed:bg-primary aria-pressed:text-primary-foreground",
									one === "positive" &&
										"aria-pressed:bg-red-300 aria-pressed:text-red-950",
								]}
							>
								{words(name, one)}
							</button>
						{/each}
					</div>
					{#if name === "hiv" && (isTreated || load !== "")}
						<div class="flex min-h-13 items-center gap-3">
							<label
								for="viral-load"
								class="min-w-0 flex-1 font-medium"
							>
								{t("added.health.test.load")}
							</label>
							<Input
								id="viral-load"
								class="w-40 bg-background text-end"
								maxlength={20}
								bind:value={
									() => load, (load) => set(index, { load })
								}
							/>
						</div>
					{/if}
				{/each}
			</Rows>
		</section>
	{/if}
	{#if hasSyphilis}
		<section class="flex flex-col gap-2.5">
			<h3 class="px-1 text-sm font-semibold">
				{t("added.health.test.stage")}
			</h3>
			<ChoiceChips
				label={t("added.health.test.stage")}
				options={STAGES.map((value) => ({
					value,
					name: t(`added.health.test.stages.${value}`),
				}))}
				selected={draft.stage === null ? [] : [draft.stage]}
				onToggle={(stage) =>
					change({ stage: draft.stage === stage ? null : stage })}
			/>
			{#if draft.stage === "primary" || draft.stage === "secondary"}
				<Rows>
					<NumberRow
						label={t("added.health.test.symptoms")}
						value={draft.symptomDays}
						max={365}
						onChange={(symptomDays) => change({ symptomDays })}
					/>
				</Rows>
			{/if}
		</section>
	{/if}
	{#if isFound || draft.treatment !== "" || draft.waitUntil !== null}
		<TextField
			label={t("added.health.test.treatment")}
			maxLength={MAX_TREATMENT}
			bind:value={
				() => draft.treatment, (treatment) => change({ treatment })
			}
		/>
		<Rows>
			<DateRow
				label={t("added.health.test.waitUntil")}
				value={draft.waitUntil}
				optional
				onChange={(waitUntil) => change({ waitUntil })}
			/>
		</Rows>
	{/if}
</HealthSheet>
<AskDelete
	bind:open={asking}
	title={t("added.health.test.deleteTitle")}
	onyes={async () => {
		if (test !== null) await removeHealth(test.id);
		open = false;
	}}
/>
