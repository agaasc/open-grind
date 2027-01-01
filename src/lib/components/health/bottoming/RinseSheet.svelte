<script lang="ts">
	import CheckIcon from "phosphor-svelte/lib/CheckIcon";
	import DropIcon from "phosphor-svelte/lib/DropIcon";

	import { Button } from "#lib/components/ui/button/index.ts";
	import { act } from "#lib/health/act.ts";
	import {
		type Line,
		rinsesToday,
		rinseState,
		startsAt,
	} from "#lib/health/bottoming.ts";
	import {
		assistant,
		changePrep,
		finishStep,
		healthItems,
		prepById,
		prepLines,
	} from "#lib/health/health.svelte.ts";
	import { looks, type PrepRinse } from "#lib/health/model.ts";
	import { formatClockTime, formatInteger } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import HealthSheet from "../HealthSheet.svelte";
	import Warning from "../Warning.svelte";

	/** One after the other, and mostly when to stop. */
	let { prepId, open = $bindable() }: { prepId: string; open: boolean } =
		$props();

	let now = $state(Date.now());
	/** It is out again, now he says how it looked. */
	let looking = $state(false);
	$effect(() => {
		if (!open) return;
		now = Date.now();
		looking = false;
		const timer = setInterval(() => (now = Date.now()), 1000);
		return () => clearInterval(timer);
	});

	const own = $derived(assistant());
	const prep = $derived(prepById(prepId));
	const line = $derived<Line | null>(
		prep === null
			? null
			: (prepLines(prep, now).find(({ kind }) => kind === "rinse") ??
					null),
	);
	const today = $derived(rinsesToday(healthItems("prep"), now));
	const how = $derived(
		prep === null
			? null
			: rinseState({
					...{ assistant: own, prep, today, now },
					until: line?.until ?? null,
				}),
	);
	const total = $derived(prep?.extra ? own.most : own.rinses);
	const left = $derived(Math.max(0, (how?.waitUntil ?? 0) - now));
	const clock = $derived(
		`${Math.floor(left / 60_000)}:${String(Math.floor((left % 60_000) / 1000)).padStart(2, "0")}`,
	);

	function answer(look: PrepRinse["look"]) {
		if (prep === null) return;
		looking = false;
		act(
			changePrep(prep, {
				rinses: [...prep.rinses, { at: Date.now(), look }],
				skipWait: false,
				extra: prep.extra && look !== "clear",
			}),
		);
	}
	function finish() {
		if (prep !== null && line !== null) act(finishStep(prep, { line }));
		open = false;
	}
</script>

{#snippet big(title: string, text: string, Icon: typeof DropIcon)}
	<div class="flex flex-col items-center gap-3 py-6 text-center">
		<span
			class="grid size-20 place-items-center rounded-full bg-primary/15 text-primary"
			aria-hidden="true"
		>
			<Icon weight="bold" class="size-9" />
		</span>
		<h3 class="text-xl font-semibold" role="status">{title}</h3>
		{#if text}<p class="text-muted-foreground">{text}</p>{/if}
	</div>
{/snippet}

{#if prep !== null && how !== null}
	<HealthSheet
		bind:open
		title={how.state === "rinse" || how.state === "wait"
			? t("added.health.bottom.number", {
					number: formatInteger(
						Math.min(total, prep.rinses.length + 1),
					),
					total: formatInteger(total),
				})
			: t("added.health.bottom.rinse")}
	>
		{#if looking}
			{@render big(t("added.health.bottom.look"), "", DropIcon)}
			{#each looks as look (look)}
				<Button
					size="lg"
					variant={look === "clear" ? "default" : "secondary"}
					onclick={() => answer(look)}
				>
					{t(`added.health.bottom.${look}`)}
				</Button>
			{/each}
			<p class="text-center text-sm text-muted-foreground">
				{t("added.health.bottom.trace")}
			</p>
		{:else if how.state === "rinse"}
			{@render big(
				t("added.health.bottom.rinseText"),
				t("added.health.bottom.howText"),
				DropIcon,
			)}
			<Button size="lg" onclick={() => (looking = true)}>
				{t("added.health.bottom.finished")}
			</Button>
			{#if prep.rinses.length > 0}
				<Button size="lg" variant="secondary" onclick={finish}>
					{t("added.health.bottom.good")}
				</Button>
			{/if}
		{:else if how.state === "wait"}
			<div class="flex flex-col items-center gap-2 py-6 text-center">
				<span
					class="text-6xl font-semibold tabular-nums"
					role="timer"
					aria-label={t("added.health.bottom.wait")}
				>
					{clock}
				</span>
				<p class="text-muted-foreground">
					{t("added.health.bottom.wait")}
				</p>
			</div>
			<p class="px-2 text-center text-sm">
				{t("added.health.bottom.waitText")}
			</p>
			<Button size="lg" onclick={finish}>
				{t("added.health.bottom.good")}
			</Button>
			<Button
				size="lg"
				variant="secondary"
				onclick={() => act(changePrep(prep, { skipWait: true }))}
			>
				{t("added.health.bottom.skipWait")}
			</Button>
		{:else}
			{@render big(
				t(
					how.state === "late"
						? "added.health.bottom.tooLate"
						: "added.health.bottom.enough",
				),
				how.state === "late"
					? t("added.health.bottom.tooLateText")
					: t("added.health.bottom.enoughText", {
							time: formatClockTime(startsAt(prep)),
						}),
				CheckIcon,
			)}
			<Button size="lg" onclick={finish}>
				{t("added.health.bottom.done")}
			</Button>
			{#if how.canMore}
				<Button
					size="lg"
					variant="secondary"
					onclick={() => act(changePrep(prep, { extra: true }))}
				>
					{t("added.health.bottom.more")}
				</Button>
			{/if}
		{/if}
		{#if line !== null && line.until !== null && !looking && (how.state === "rinse" || how.state === "wait")}
			<p class="text-center text-sm text-muted-foreground">
				{t("added.health.bottom.lastAt", {
					time: formatClockTime(line.until),
				})}
			</p>
		{/if}
		<Warning text={t("added.health.bottom.pain")} />
	</HealthSheet>
{/if}
