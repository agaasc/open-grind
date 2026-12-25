<script lang="ts">
	import { goto } from "$app/navigation";

	import { quickFilterChips } from "#lib/components/filters/quick-filter-chips.svelte.ts";
	import { searchState } from "#lib/search/search-state.svelte.ts";
	import SearchButton from "../../../chat/search/SearchButton.svelte";

	const chips = quickFilterChips();
</script>

<SearchButton
	onclick={() => {
		searchState.show("browse");
		void goto("/chat");
	}}
	{@attach chips.chip("search")}
/>
