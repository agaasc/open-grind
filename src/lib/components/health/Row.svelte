<script lang="ts">
	import CaretRightIcon from "phosphor-svelte/lib/CaretRightIcon";
	import type { Snippet } from "svelte";

	/** One line of a card: a name, a value and, when it opens something, an arrow. */
	let {
		label,
		value,
		tone = "plain",
		onclick,
		end,
	}: {
		label: string;
		value?: string;
		tone?: "plain" | "bad" | "waiting";
		onclick?: () => void;
		end?: Snippet;
	} = $props();
	const tones = {
		plain: "text-muted-foreground",
		bad: "font-semibold text-red-300",
		waiting: "font-semibold text-primary",
	};
</script>

{#snippet inside()}
	<span class="min-w-20 flex-1 text-start font-medium">{label}</span>
	{#if value !== undefined}
		<span class={["text-end text-sm", tones[tone]]}>{value}</span>
	{/if}
	{@render end?.()}
{/snippet}

{#if onclick}
	<button
		type="button"
		{onclick}
		class="flex min-h-11 items-center gap-3 py-1"
	>
		{@render inside()}
		<CaretRightIcon
			class="size-4 shrink-0 text-muted-foreground rtl:-scale-x-100"
			aria-hidden="true"
		/>
	</button>
{:else}
	<div class="flex min-h-11 items-center gap-3 py-1">
		{@render inside()}
	</div>
{/if}
