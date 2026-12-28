<script lang="ts">
	import type { Suggestion } from "#lib/chat-details/suggest.ts";
	import { wordsFor } from "#lib/chat-details/words-for.ts";

	let { suggestions }: { suggestions: readonly Suggestion[] } = $props();
</script>

<span class="flex min-w-0 flex-wrap gap-1.5">
	{#each suggestions as suggestion (suggestion.id)}
		<span
			class="rounded-full bg-primary/15 px-3 py-1 text-sm font-medium text-primary"
		>
			{wordsFor(suggestion)}
		</span>
	{/each}
</span>
