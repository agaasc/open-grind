<script lang="ts">
	import StarIcon from "phosphor-svelte/lib/StarIcon";
	import ThumbsDownIcon from "phosphor-svelte/lib/ThumbsDownIcon";
	import ThumbsUpIcon from "phosphor-svelte/lib/ThumbsUpIcon";

	import { t } from "#lib/i18n/index.ts";
	import type { Taste } from "#lib/private-history/model.ts";

	/** Dashed, so that nobody takes it for a tag of his profile. */
	let {
		name,
		taste,
		mine = false,
	}: { name: string; taste: Taste; mine?: boolean } = $props();
</script>

<span
	class={[
		"flex min-h-8 items-center gap-1.5 rounded-full border-[1.5px] border-dashed px-3 text-sm font-medium",
		taste === "likes"
			? "border-primary text-primary"
			: "border-destructive text-destructive",
	]}
>
	{#if taste === "likes"}
		<ThumbsUpIcon
			weight="bold"
			aria-label={t("added.private.taste.likes")}
		/>
	{:else}
		<ThumbsDownIcon
			weight="bold"
			aria-label={t("added.private.taste.dislikes")}
		/>
	{/if}
	<span translate="no">{name}</span>
	{#if mine}
		<StarIcon
			weight="fill"
			class="size-3.5"
			aria-label={t("added.private.taste.mine")}
		/>
	{/if}
</span>
