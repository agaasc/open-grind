<script lang="ts">
	import type { ClassValue } from "svelte/elements";

	import { t } from "#lib/i18n/index.ts";
	import type { Match } from "#lib/meets/match.ts";

	/** From here on he fits well. */
	const WELL = 70;

	let { match, class: className }: { match: Match; class?: ClassValue } =
		$props();
</script>

<span
	data-slot="match"
	class={[
		"shrink-0 font-semibold tabular-nums",
		match.percent >= WELL ? "text-primary" : "text-neutral-300",
		className,
	]}
>
	{t("added.meets.fit.percent", { percent: String(match.percent) })}
</span>
