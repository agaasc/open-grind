<script lang="ts">
	import CoffeeIcon from "phosphor-svelte/lib/CoffeeIcon";
	import FlameIcon from "phosphor-svelte/lib/FlameIcon";
	import HandWavingIcon from "phosphor-svelte/lib/HandWavingIcon";

	import type { MeetingKind } from "#lib/private-history/model.ts";

	let {
		kind,
		class: className = "size-5 shrink-0",
	}: { kind: MeetingKind; class?: string } = $props();

	const Icon = $derived(
		{ sex: FlameIcon, date: CoffeeIcon, hi: HandWavingIcon }[kind],
	);
</script>

<Icon weight="bold" class={className} aria-hidden="true" />
