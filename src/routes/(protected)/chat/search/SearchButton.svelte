<script lang="ts">
	import MagnifyingGlassIcon from "phosphor-svelte/lib/MagnifyingGlassIcon";

	import { Button } from "#lib/components/ui/button/index.ts";
	import { t } from "#lib/i18n/index.ts";

	let {
		onclick,
		...attachments
	}: { onclick: () => void; [attachment: symbol]: unknown } = $props();
</script>

<Button
	data-slot="search-button"
	aria-label={t("added.search.a11y.open")}
	{onclick}
	{...attachments}
>
	<MagnifyingGlassIcon weight="bold" />
</Button>
