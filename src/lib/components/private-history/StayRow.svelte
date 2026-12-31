<script lang="ts">
	import CaretRightIcon from "phosphor-svelte/lib/CaretRightIcon";

	import { t } from "#lib/i18n/index.ts";
	import { planNames, stayDays } from "#lib/meets/plan-text.svelte.ts";
	import { starsOf, type Stay, timesSex } from "#lib/meets/stays.ts";
	import type { Meeting } from "#lib/private-history/model.ts";
	import Stars from "./Stars.svelte";

	/** Several days with someone, on one line that opens all of them. */
	let {
		stay,
		sessions,
		named = false,
	}: { stay: Stay; sessions: readonly Meeting[]; named?: boolean } = $props();

	const stars = $derived(starsOf(stay, sessions));
	const times = $derived(timesSex(sessions));
</script>

<a
	href="/settings/stay/{stay.id}"
	data-slot="stay"
	class="flex w-full items-center gap-2 py-3 text-start text-sm"
>
	<span class="flex min-w-0 flex-1 flex-col gap-1">
		<span class="flex items-center justify-between gap-2">
			<span class="min-w-0 truncate font-semibold">
				{#if named}<span translate="no">{planNames(stay)}</span>,{/if}
				{stayDays(stay)}
			</span>
			{#if stars !== null}<Stars {stars} />{/if}
		</span>
		<span class="truncate text-muted-foreground">
			{[
				stay.place,
				times > 0
					? t("added.meets.stay.sexCount", { count: times })
					: "",
			]
				.filter((part) => part !== "")
				.join(", ")}
		</span>
	</span>
	<CaretRightIcon class="size-4 shrink-0 text-muted-foreground" />
</a>
