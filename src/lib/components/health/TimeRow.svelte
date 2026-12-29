<script lang="ts">
	import type { Snippet } from "svelte";

	import { Input } from "#lib/components/ui/input/index.ts";
	import { fromTimeText, toTimeText } from "#lib/health/days.ts";

	let {
		label,
		minutes,
		onChange,
		end,
	}: {
		label: string;
		/** After midnight. */
		minutes: number;
		onChange: (minutes: number) => void;
		end?: Snippet;
	} = $props();
	const id = $props.id();

	function set(text: string) {
		const next = fromTimeText(text);
		if (next !== null) onChange(next);
	}
</script>

<div class="flex min-h-13 items-center gap-3">
	<label for={id} class="min-w-0 flex-1 font-medium">{label}</label>
	<Input
		{id}
		type="time"
		class="w-28 appearance-none bg-background text-end"
		bind:value={() => toTimeText(minutes), set}
	/>
	{@render end?.()}
</div>
