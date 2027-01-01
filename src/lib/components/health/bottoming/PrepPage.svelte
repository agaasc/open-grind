<script lang="ts">
	import GearIcon from "phosphor-svelte/lib/GearIcon";

	import { Button } from "#lib/components/ui/button/index.ts";
	import { act } from "#lib/health/act.ts";
	import { nextErectionHelper } from "#lib/health/doses.ts";
	import { startsAt } from "#lib/health/bottoming.ts";
	import {
		lineName,
		lineText,
		lineTime,
	} from "#lib/health/bottoming.svelte.ts";
	import {
		changeHealth,
		changePrep,
		finishStep,
		healthItems,
		helperFor,
		prepById,
		prepLines,
	} from "#lib/health/health.svelte.ts";
	import { names } from "#lib/health/who.svelte.ts";
	import { formatClockTime } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import { goBack } from "#lib/util/history.ts";
	import { getNow } from "#lib/util/now.ts";
	import Row from "../Row.svelte";
	import Rows from "../Rows.svelte";
	import Warning from "../Warning.svelte";
	import FoodSheet from "./FoodSheet.svelte";
	import RinseSheet from "./RinseSheet.svelte";
	import StepIcon from "./StepIcon.svelte";

	/** All steps of one meet, by the clock. */
	let { prepId }: { prepId: string } = $props();

	const now = $derived(getNow());
	const prep = $derived(prepById(prepId));
	const lines = $derived(prep === null ? [] : prepLines(prep, now));
	const plan = $derived(
		prep?.plan ? privateHistory.planById(prep.plan) : null,
	);
	const who = names();
	const him = $derived(who(plan?.people ?? []));
	const helper = $derived(prep === null ? null : helperFor(prep));
	const tooSoon = $derived(
		helper === null
			? null
			: nextErectionHelper(healthItems("dose"), helper.id),
	);
	const POPPERS = /popper/iu;
	const poppers = $derived(
		plan?.agreed.filter((tag) => POPPERS.test(tag)) ?? [],
	);

	let eating = $state(false);
	let rinsing = $state(false);

	function withoutHelper() {
		const planned = healthItems("planned").find(
			({ id }) => id === prep?.plan,
		);
		if (!planned) return;
		const { id, ...item } = planned;
		act(changeHealth([{ id, item: { ...item, helper: null } }]));
	}
	function withoutPoppers() {
		if (plan === null) return;
		const { kind, v, id, createdAt, updatedAt, ...draft } = plan;
		void [kind, v, createdAt, updatedAt];
		act(
			privateHistory.savePlan({
				id,
				draft: {
					...draft,
					agreed: draft.agreed.filter((tag) => !POPPERS.test(tag)),
				},
			}),
		);
	}
	function stop() {
		if (prep === null) return;
		act(changePrep(prep, { stopped: true }));
		goBack({ fallback: "/chat" });
	}
</script>

{#if prep !== null}
	<div class="flex flex-col gap-4" data-slot="prep-page">
		<div class="flex items-center">
			<h2 class="flex-1 px-1 text-xl font-semibold">
				{t("added.health.bottom.prepFor", {
					time: formatClockTime(startsAt(prep)),
				})}
			</h2>
			<Button
				variant="ghost"
				size="icon-lg"
				href="/settings/bottoming"
				aria-label={t("added.health.bottom.settings")}
			>
				<GearIcon weight="bold" class="size-5.5" />
			</Button>
		</div>
		{#if helper !== null && poppers.length > 0}
			<Warning
				text={t("added.health.bottom.poppers", { name: helper.name })}
			/>
			<div class="flex gap-2">
				<Button class="flex-1" onclick={withoutHelper}>
					{t("added.health.bottom.without", { name: helper.name })}
				</Button>
				<Button
					variant="secondary"
					class="flex-1"
					onclick={withoutPoppers}
				>
					{t("added.health.bottom.without", {
						name: t("added.health.bottom.popperName"),
					})}
				</Button>
			</div>
		{:else if helper !== null}
			<Warning
				text={t("added.health.warn.poppers", { name: helper.name })}
			/>
		{/if}
		<ol class="flex flex-col gap-1 rounded-3xl bg-card p-4">
			{#each lines as line, index (line.id)}
				{@const isDone = line.state === "done"}
				<li class="flex items-stretch gap-3">
					<span class="flex flex-col items-center gap-1">
						<StepIcon
							kind={line.kind}
							done={isDone}
							active={line.state === "now"}
						/>
						{#if index < lines.length - 1}
							<span
								class="min-h-3 w-0.5 flex-1 bg-border"
								aria-hidden="true"
							></span>
						{/if}
					</span>
					<button
						type="button"
						disabled={line.kind === "meet" || line.kind === "stop"}
						aria-pressed={isDone}
						onclick={() => {
							if (line.kind === "rinse" && !isDone) {
								rinsing = true;
								return;
							}
							if (isDone) {
								const { [line.id]: _, ...done } = prep.done;
								act(changePrep(prep, { done }));
							} else act(finishStep(prep, { line }));
						}}
						class="flex min-w-0 flex-1 flex-col gap-0.5 pb-3 text-start"
					>
						<span class="flex w-full items-baseline gap-2">
							<span
								class={[
									"min-w-0 flex-1 font-semibold",
									isDone && "text-muted-foreground",
								]}
							>
								{line.kind === "meet" && him
									? him
									: lineName(line, prep)}
							</span>
							<span
								class={[
									"shrink-0 text-sm font-semibold",
									line.state === "now"
										? "text-primary"
										: "text-muted-foreground",
								]}
							>
								{lineTime(line)}
							</span>
						</span>
						<span class="text-sm text-muted-foreground">
							{line.kind === "helper" &&
							!isDone &&
							tooSoon !== null &&
							tooSoon > line.from
								? t("added.health.bottom.withdrawn", {
										time: formatClockTime(tooSoon),
									})
								: lineText(line)}
						</span>
					</button>
				</li>
			{/each}
		</ol>
		<h3 class="px-1 text-sm font-semibold">
			{t("added.health.bottom.lateTitle")}
		</h3>
		<div class="flex gap-2">
			{#each [-15, 15, 30] as minutes (minutes)}
				<Button
					variant="secondary"
					class="flex-1"
					onclick={() =>
						act(changePrep(prep, { later: prep.later + minutes }))}
				>
					{minutes > 0
						? t("added.health.bottom.plus", {
								minutes: String(minutes),
							})
						: t("added.health.bottom.minus", {
								minutes: String(-minutes),
							})}
				</Button>
			{/each}
		</div>
		<Rows>
			<Row
				label={t("added.health.bottom.food")}
				onclick={() => (eating = true)}
			/>
			<Row
				label={t("added.health.bottom.how")}
				onclick={() => (rinsing = true)}
			/>
		</Rows>
		<Button variant="secondary" size="lg" onclick={stop}>
			{t("added.health.bottom.stopToday")}
		</Button>
	</div>
	<FoodSheet bind:open={eating} />
	<RinseSheet {prepId} bind:open={rinsing} />
{/if}
