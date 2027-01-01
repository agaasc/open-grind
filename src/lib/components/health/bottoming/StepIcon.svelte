<script lang="ts">
	import CheckIcon from "phosphor-svelte/lib/CheckIcon";
	import DropIcon from "phosphor-svelte/lib/DropIcon";
	import FlameIcon from "phosphor-svelte/lib/FlameIcon";
	import ForkKnifeIcon from "phosphor-svelte/lib/ForkKnifeIcon";
	import ListChecksIcon from "phosphor-svelte/lib/ListChecksIcon";
	import PauseIcon from "phosphor-svelte/lib/PauseIcon";
	import PillIcon from "phosphor-svelte/lib/PillIcon";
	import ToiletIcon from "phosphor-svelte/lib/ToiletIcon";

	import type { LineKind } from "#lib/health/bottoming.ts";

	let {
		kind,
		done = false,
		active = false,
	}: { kind: LineKind; done?: boolean; active?: boolean } = $props();
	const icons = {
		...{ meal: ForkKnifeIcon, toilet: ToiletIcon, rinse: DropIcon },
		...{ stop: PauseIcon, own: ListChecksIcon, meet: FlameIcon },
		...{ helper: PillIcon, stool: PillIcon },
	};
	const Icon = $derived(done ? CheckIcon : icons[kind]);
</script>

<span
	aria-hidden="true"
	class={[
		"grid size-11 shrink-0 place-items-center rounded-full",
		active
			? "bg-primary text-primary-foreground"
			: "bg-background text-primary",
		done && "text-muted-foreground",
	]}
>
	<Icon weight={active ? "fill" : "bold"} class="size-5.5" />
</span>
