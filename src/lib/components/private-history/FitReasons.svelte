<script lang="ts">
	import CheckIcon from "phosphor-svelte/lib/CheckIcon";
	import XIcon from "phosphor-svelte/lib/XIcon";

	import { t } from "#lib/i18n/index.ts";
	import { levelNames, reasonName } from "#lib/meets/match.svelte.ts";
	import type { Match } from "#lib/meets/match.ts";
	import MatchBadge from "./MatchBadge.svelte";

	let { match, metres }: { match: Match; metres: number | null } = $props();

	const verdict = $derived(
		match.percent >= 70
			? t("added.meets.fit.well")
			: match.percent >= 40
				? t("added.meets.fit.partly")
				: t("added.meets.fit.badly"),
	);
</script>

<div class="flex flex-col gap-2" data-slot="fit">
	<div class="flex items-center gap-3">
		<span class="flex flex-1 flex-col">
			<span class="font-semibold">{verdict}</span>
			<span class="text-sm text-muted-foreground">
				{t("added.meets.into.points", {
					points: String(match.points),
					of: String(match.of),
				})}
			</span>
		</span>
		<MatchBadge {match} class="text-3xl leading-none" />
	</div>
	<ul class="flex flex-col gap-1 text-sm">
		{#each match.reasons as reason (reason.key)}
			<li class="flex min-h-7 items-center gap-2">
				{#if reason.fits}
					<CheckIcon
						weight="bold"
						class="size-4 shrink-0 text-green-400"
						aria-hidden="true"
					/>
				{:else}
					<XIcon
						weight="bold"
						class="size-4 shrink-0 text-orange-400"
						aria-hidden="true"
					/>
				{/if}
				<span class="min-w-0 flex-1">{reasonName(reason, metres)}</span>
				<span class="text-muted-foreground">
					{t(levelNames[reason.level]!)}
				</span>
			</li>
		{/each}
	</ul>
</div>
