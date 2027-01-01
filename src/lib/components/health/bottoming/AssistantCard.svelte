<script lang="ts">
	import CaretRightIcon from "phosphor-svelte/lib/CaretRightIcon";

	import { Button } from "#lib/components/ui/button/index.ts";
	import { act } from "#lib/health/act.ts";
	import { isOpen, type Line, startsAt } from "#lib/health/bottoming.ts";
	import {
		lineName,
		lineText,
		lineTime,
	} from "#lib/health/bottoming.svelte.ts";
	import {
		changePrep,
		finishStep,
		prepLines,
	} from "#lib/health/health.svelte.ts";
	import type { Prep, WithId } from "#lib/health/model.ts";
	import { formatClockTime } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import FoodSheet from "./FoodSheet.svelte";
	import RinseSheet from "./RinseSheet.svelte";
	import StepIcon from "./StepIcon.svelte";

	/** The step that is due, with what he can do about it. */
	let { prep, who, now }: { prep: WithId<Prep>; who: string; now: number } =
		$props();

	const lines = $derived(prepLines(prep, now));
	const open = $derived(isOpen(prep, { lines, now }));
	const due = $derived(lines.filter(({ state }) => state === "now"));
	const next = $derived(lines.find(({ state }) => state === "next") ?? null);
	const shown = $derived<Line[]>(
		due.length > 0 ? due : next === null ? [] : [next],
	);
	const start = $derived(formatClockTime(startsAt(prep)));
	let eating = $state(false);
	let rinsing = $state(false);
</script>

{#if !open}
	<a
		href="/settings/bottoming/{encodeURIComponent(prep.id)}"
		data-slot="assistant"
		class="flex items-center gap-3 rounded-2xl bg-secondary p-4"
	>
		<StepIcon kind="rinse" />
		<span class="min-w-0 flex-1">
			<span class="block font-semibold">
				{t("added.health.bottom.title")}
			</span>
			<span class="block text-sm text-muted-foreground">
				{t("added.health.bottom.first", {
					time: formatClockTime(lines[0]?.from ?? startsAt(prep)),
				})}{who ? `, ${who}` : ""}
			</span>
		</span>
		<CaretRightIcon class="size-4.5 shrink-0" />
	</a>
{:else}
	<section
		data-slot="assistant"
		aria-label={t("added.health.bottom.title")}
		class="flex flex-col gap-3.5 rounded-3xl bg-primary/15 p-4"
	>
		{#each shown as line (line.id)}
			<a
				href="/settings/bottoming/{encodeURIComponent(prep.id)}"
				class="flex items-center gap-3"
			>
				<StepIcon kind={line.kind} active={line.state === "now"} />
				<span class="flex min-w-0 flex-1 flex-col">
					<span class="text-lg font-semibold">
						{line.kind === "meet" && who
							? who
							: lineName(line, prep)}
					</span>
					<span class="text-sm">
						{line.kind === "meet"
							? start
							: t("added.health.bottom.for", {
									when: lineTime(line),
									time: start,
								})}
					</span>
				</span>
				<CaretRightIcon weight="bold" class="size-4.5 shrink-0" />
			</a>
			<p class="text-sm">{lineText(line)}</p>
			{#if line.kind === "rinse"}
				<Button size="lg" onclick={() => (rinsing = true)}>
					{t("added.health.bottom.start")}
				</Button>
			{:else if line.kind === "meal"}
				<Button
					size="lg"
					onclick={() => act(finishStep(prep, { line }))}
				>
					{t("added.health.bottom.eaten")}
				</Button>
			{:else if line.kind !== "stop" && line.kind !== "meet"}
				<Button
					size="lg"
					onclick={() => act(finishStep(prep, { line }))}
				>
					{t(
						line.step === null
							? "added.health.taken"
							: "added.health.bottom.done",
					)}
				</Button>
			{/if}
			{#if line.kind !== "stop" && line.kind !== "meet"}
				<div class="flex gap-2">
					<Button
						variant="ghost"
						class="flex-1 bg-background"
						onclick={() =>
							act(finishStep(prep, { line, taken: false }))}
					>
						{t("added.health.bottom.notNeeded")}
					</Button>
					{#if line.kind === "meal"}
						<Button
							variant="ghost"
							class="flex-1 bg-background"
							onclick={() => (eating = true)}
						>
							{t("added.health.bottom.food")}
						</Button>
					{:else}
						<Button
							variant="ghost"
							class="flex-1 bg-background"
							onclick={() =>
								act(
									changePrep(prep, {
										later: prep.later + 15,
									}),
								)}
						>
							{t("added.health.bottom.plus", { minutes: "15" })}
						</Button>
					{/if}
				</div>
			{/if}
		{/each}
		{#if due.length > 0 && next !== null}
			<p class="text-sm">
				{t("added.health.bottom.next", {
					time: formatClockTime(next.from),
					name:
						next.kind === "meet" && who
							? who
							: lineName(next, prep),
				})}
			</p>
		{/if}
	</section>
{/if}
<FoodSheet bind:open={eating} />
<RinseSheet prepId={prep.id} bind:open={rinsing} />
