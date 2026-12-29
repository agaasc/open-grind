<script lang="ts">
	import CalendarCheckIcon from "phosphor-svelte/lib/CalendarCheckIcon";
	import CheckCircleIcon from "phosphor-svelte/lib/CheckCircleIcon";
	import HeartIcon from "phosphor-svelte/lib/HeartIcon";
	import ProhibitIcon from "phosphor-svelte/lib/ProhibitIcon";
	import type { ClassValue } from "svelte/elements";

	import { t } from "#lib/i18n/index.ts";
	import { markColors, markNames } from "#lib/private-history/describe.ts";
	import type { Mark } from "#lib/private-history/model.ts";

	let {
		status,
		named = true,
		class: className = "size-4 shrink-0",
	}: {
		status: Mark;
		/** Off where the name stands beside it anyway. */
		named?: boolean;
		class?: ClassValue;
	} = $props();

	const icons = {
		planned: { Icon: CalendarCheckIcon, weight: "fill" },
		met: { Icon: CheckCircleIcon, weight: "fill" },
		again: { Icon: HeartIcon, weight: "fill" },
		never: { Icon: ProhibitIcon, weight: "bold" },
	} as const;
	const { Icon, weight } = $derived(icons[status]);
</script>

<Icon
	{weight}
	data-slot="private-status"
	data-status={status}
	class={[markColors[status], className]}
	aria-hidden="true"
/>
{#if named}
	<span class="sr-only">{t(markNames[status])}</span>
{/if}
