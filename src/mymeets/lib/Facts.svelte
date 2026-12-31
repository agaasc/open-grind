<script lang="ts">
	import type { Fact } from "./facts";

	let { facts }: { facts: readonly Fact[] } = $props();
</script>

{#if facts.length > 0}
	<dl class="flex flex-col rounded-3xl bg-card px-4 py-2" data-slot="facts">
		{#each facts as { name, value } (name)}
			<div class="flex min-h-10 items-center gap-3 py-1">
				<dt class="shrink-0 text-sm text-muted-foreground">{name}</dt>
				<dd
					class="min-w-0 flex-1 text-end text-sm font-medium wrap-anywhere select-text"
				>
					{value}
				</dd>
			</div>
		{/each}
	</dl>
{/if}
