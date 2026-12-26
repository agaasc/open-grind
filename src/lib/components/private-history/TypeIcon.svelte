<script lang="ts">
	import CoffeeIcon from "phosphor-svelte/lib/CoffeeIcon";
	import FlameIcon from "phosphor-svelte/lib/FlameIcon";
	import HandWavingIcon from "phosphor-svelte/lib/HandWavingIcon";

	import type { MeetingType } from "#lib/private-history/model.ts";

	let {
		type,
		class: className = "size-5 shrink-0",
	}: { type: MeetingType; class?: string } = $props();

	const Icon = $derived(
		{ hookup: FlameIcon, date: CoffeeIcon, hi: HandWavingIcon }[type],
	);
</script>

<Icon weight="bold" class={className} aria-hidden="true" />
