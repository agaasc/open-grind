<script lang="ts">
	import CalendarPlusIcon from "phosphor-svelte/lib/CalendarPlusIcon";
	import ChatSlashIcon from "phosphor-svelte/lib/ChatSlashIcon";
	import CheckCircleIcon from "phosphor-svelte/lib/CheckCircleIcon";
	import HeartIcon from "phosphor-svelte/lib/HeartIcon";
	import ProhibitIcon from "phosphor-svelte/lib/ProhibitIcon";
	import type { ClassValue } from "svelte/elements";

	import {
		statusColors,
		statusNames,
	} from "#lib/private-history/describe.ts";
	import { t } from "#lib/i18n/index.ts";
	import type { PersonStatus } from "#lib/private-history/model.ts";

	let {
		status,
		named = true,
		class: className = "size-4 shrink-0",
	}: {
		status: PersonStatus;
		/** Off where the name stands beside it anyway. */
		named?: boolean;
		class?: ClassValue;
	} = $props();

	const icons = {
		met: { Icon: CheckCircleIcon, weight: "fill" },
		prospective: { Icon: CalendarPlusIcon, weight: "fill" },
		dating: { Icon: HeartIcon, weight: "fill" },
		notForMe: { Icon: ProhibitIcon, weight: "bold" },
		notIntoMe: { Icon: ChatSlashIcon, weight: "bold" },
	} as const;
	const { Icon, weight } = $derived(icons[status]);
</script>

<Icon
	{weight}
	data-slot="private-status"
	data-status={status}
	class={[statusColors[status], className]}
	aria-hidden="true"
/>
{#if named}
	<span class="sr-only">{t(statusNames[status])}</span>
{/if}
