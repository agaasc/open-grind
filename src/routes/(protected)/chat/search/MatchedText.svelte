<script lang="ts">
	import type { TextMatch } from "#lib/search/match.ts";

	let { text, match }: { text: string; match: TextMatch | null } = $props();
</script>

<span translate="no"
	>{#if match}{match.before}<mark
			class="bg-transparent font-semibold text-primary">{match.hit}</mark
		>{match.after}{:else}{text}{/if}</span
>
