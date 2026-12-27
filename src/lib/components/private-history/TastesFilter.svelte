<script lang="ts">
	import LockKeyIcon from "phosphor-svelte/lib/LockKeyIcon";
	import ThumbsDownIcon from "phosphor-svelte/lib/ThumbsDownIcon";
	import ThumbsUpIcon from "phosphor-svelte/lib/ThumbsUpIcon";

	import SwitchField from "#lib/components/ui/switch-field/SwitchField.svelte";
	import { t } from "#lib/i18n/index.ts";
	import type { HistoryFilter } from "#lib/private-history/history-filter.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";

	let {
		filter,
		onChange,
	}: {
		filter: HistoryFilter;
		onChange: (filter: HistoryFilter) => void;
	} = $props();

	const kinks = $derived(privateHistory.settings.myKinks);
	const tags = $derived(
		[
			...new Set([
				...privateHistory.settings.tastes,
				...privateHistory.people.flatMap(({ tastes }) =>
					Object.keys(tastes),
				),
			]),
		].sort(
			(a, b) =>
				Number(kinks.includes(b)) - Number(kinks.includes(a)) ||
				a.localeCompare(b),
		),
	);

	/** Likes it, does not like it, does not matter. */
	function next(tag: string) {
		const { [tag]: before, ...others } = filter.tastes;
		onChange({
			...filter,
			tastes:
				before === undefined
					? { ...others, [tag]: "likes" }
					: before === "likes"
						? { ...others, [tag]: "dislikes" }
						: others,
		});
	}
</script>

<section
	class="flex flex-col gap-3"
	data-slot="tastes-filter"
	aria-label={t("added.private.taste.title")}
>
	<h3 class="flex items-center gap-2 text-sm font-medium">
		<LockKeyIcon weight="bold" class="size-4 text-primary" />
		{t("added.private.taste.title")}
	</h3>
	<SwitchField
		title={t("added.private.taste.myKinks")}
		description={kinks.length === 0
			? t("added.private.taste.noKinks")
			: undefined}
		disabled={kinks.length === 0 && !filter.myKinks}
		bind:checked={
			() => filter.myKinks, (myKinks) => onChange({ ...filter, myKinks })
		}
	/>
	<div class="flex flex-wrap gap-2">
		{#each tags as tag (tag)}
			{@const taste = filter.tastes[tag]}
			<button
				type="button"
				aria-pressed={taste !== undefined}
				aria-label={taste === undefined
					? tag
					: t(`added.private.taste.a11y.${taste}`, { tag })}
				onclick={() => next(tag)}
				class={[
					"flex min-h-11 items-center gap-2 rounded-full border-[1.5px] border-dashed px-4 text-sm font-medium",
					{
						likes: "border-primary bg-primary/15 text-primary",
						dislikes:
							"border-destructive bg-destructive/15 text-destructive",
						any: "border-muted-foreground/60",
					}[taste ?? "any"],
				]}
			>
				{#if taste === "likes"}
					<ThumbsUpIcon weight="bold" class="size-4" />
				{:else if taste === "dislikes"}
					<ThumbsDownIcon weight="bold" class="size-4" />
				{/if}
				<span translate="no">{tag}</span>
			</button>
		{/each}
	</div>
	<p class="text-sm text-muted-foreground">
		{t("added.private.taste.taps")}
	</p>
</section>
