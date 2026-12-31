<script lang="ts">
	import type { ClassValue } from "svelte/elements";

	let { class: className }: { class?: ClassValue } = $props();
</script>

<span
	aria-hidden="true"
	class={[
		"grid place-items-center rounded-[23%] bg-[#16324f] text-primary",
		className,
	]}
>
	<svg
		viewBox="0 0 24 24"
		class="size-[72%]"
		fill="none"
		stroke="currentColor"
		stroke-width="1.9"
	>
		<circle cx="8.4" cy="12" r="6.9" />
		<circle cx="15.6" cy="12" r="6.9" />
	</svg>
</span>
