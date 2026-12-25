<script lang="ts">
	import StarIcon from "phosphor-svelte/lib/StarIcon";

	import { formatInteger } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import { MAX_STARS } from "#lib/private-history/model.ts";

	let {
		stars,
		class: className = "size-3.5",
	}: {
		stars: number;
		class?: string;
	} = $props();
</script>

<span
	role="img"
	aria-label={t("added.private.stars.a11y.rating", {
		stars: formatInteger(stars),
	})}
	class="flex shrink-0 gap-0.5 text-primary"
>
	{#each { length: MAX_STARS }, index (index)}
		<StarIcon
			weight={index < Math.round(stars) ? "fill" : "regular"}
			class={className}
		/>
	{/each}
</span>
