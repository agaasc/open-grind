<script lang="ts">
	import CalendarPlusIcon from "phosphor-svelte/lib/CalendarPlusIcon";
	import ChatSlashIcon from "phosphor-svelte/lib/ChatSlashIcon";
	import CheckCircleIcon from "phosphor-svelte/lib/CheckCircleIcon";
	import HandshakeIcon from "phosphor-svelte/lib/HandshakeIcon";
	import HeartBreakIcon from "phosphor-svelte/lib/HeartBreakIcon";
	import HeartIcon from "phosphor-svelte/lib/HeartIcon";
	import ProhibitIcon from "phosphor-svelte/lib/ProhibitIcon";
	import UserCircleIcon from "phosphor-svelte/lib/UserCircleIcon";
	import UsersIcon from "phosphor-svelte/lib/UsersIcon";
	import type { ClassValue } from "svelte/elements";

	import { markColors, markNames } from "#lib/private-history/describe.ts";
	import { t } from "#lib/i18n/index.ts";
	import type { PersonStatus, Relation } from "#lib/private-history/model.ts";

	let {
		status,
		named = true,
		class: className = "size-4 shrink-0",
	}: {
		status: PersonStatus | Relation;
		/** Off where the name stands beside it anyway. */
		named?: boolean;
		class?: ClassValue;
	} = $props();

	const icons = {
		partner: { Icon: UsersIcon, weight: "fill" },
		ex: { Icon: HeartBreakIcon, weight: "fill" },
		friend: { Icon: HandshakeIcon, weight: "fill" },
		acquaintance: { Icon: UserCircleIcon, weight: "fill" },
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
	class={[markColors[status], className]}
	aria-hidden="true"
/>
{#if named}
	<span class="sr-only">{t(markNames[status])}</span>
{/if}
