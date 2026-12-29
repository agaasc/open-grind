<script lang="ts">
	import { page } from "$app/state";

	import { holdForMarks } from "#lib/private-history/hold-to-open.ts";

	const here = $derived(page.url.pathname === "/settings/app");

	$effect(() => {
		if (!here) return;
		const bar = document.querySelector("h1")?.closest("nav");
		if (!bar) return;
		// The whole bar, because the title alone is easy to miss.
		const release = holdForMarks({
			accepts: (target) => target.closest("a, button") === null,
		})(bar);
		return () => release?.();
	});
</script>
