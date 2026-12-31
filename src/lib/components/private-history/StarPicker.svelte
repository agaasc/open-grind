<script lang="ts">
	import StarIcon from "phosphor-svelte/lib/StarIcon";

	import { Button } from "#lib/components/ui/button/index.ts";
	import { formatInteger } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import { MAX_STARS } from "#lib/private-history/model.ts";

	/** 0 while it is not rated. The same star again takes it back. */
	let { stars = $bindable() }: { stars: number } = $props();
</script>

<div
	role="group"
	aria-label={t("added.private.meeting.stars")}
	class="flex justify-center"
>
	{#each { length: MAX_STARS }, index (index)}
		{@const value = index + 1}
		<Button
			variant="ghost"
			size="icon-lg"
			class="size-14"
			aria-pressed={stars === value}
			aria-label={t("added.private.stars.a11y.rating", {
				stars: formatInteger(value),
			})}
			onclick={() => (stars = stars === value ? 0 : value)}
		>
			<StarIcon
				weight={value <= stars ? "fill" : "regular"}
				class={[
					"size-10",
					value <= stars ? "text-primary" : "text-muted-foreground",
				]}
			/>
		</Button>
	{/each}
</div>
