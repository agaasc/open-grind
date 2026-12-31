<script lang="ts">
	import type { Snippet } from "svelte";

	let { children, label }: { children: Snippet; label?: string } = $props();
</script>

<div
	role={label ? "group" : undefined}
	aria-label={label}
	class="flex flex-col rounded-2xl bg-secondary px-4 py-1.5"
>
	{@render children()}
</div>
