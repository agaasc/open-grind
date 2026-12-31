<script lang="ts">
	import LockKeyIcon from "phosphor-svelte/lib/LockKeyIcon";
	import PlusIcon from "phosphor-svelte/lib/PlusIcon";

	import { Button } from "#lib/components/ui/button/index.ts";
	import { formatInteger } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import { likedOf } from "#lib/private-history/history-filter.ts";
	import { likedTags, type Tastes } from "#lib/private-history/model.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import TastesSheet from "./TastesSheet.svelte";
	import TasteTag from "./TasteTag.svelte";

	let {
		name,
		tastes,
		onChange,
	}: {
		name: string;
		tastes: Tastes;
		onChange: (tastes: Tastes) => void;
	} = $props();

	const kinks = $derived(likedTags(privateHistory.settings));
	// What he likes comes first, and of that his own kinks.
	const shown = $derived(
		Object.entries(tastes).sort(
			([a, one], [b, other]) =>
				Number(other === "likes") - Number(one === "likes") ||
				Number(kinks.includes(b)) - Number(kinks.includes(a)) ||
				a.localeCompare(b),
		),
	);
	let editing = $state(false);
</script>

<section
	class="mt-4 flex flex-col gap-2"
	data-slot="private-tastes"
	aria-label={t("added.private.taste.title")}
>
	<h2 class="flex items-center gap-2 text-sm font-semibold">
		<LockKeyIcon weight="bold" class="size-4 text-primary" />
		{t("added.private.taste.title")}
	</h2>
	{#if shown.length > 0}
		<div class="flex flex-wrap gap-1.5">
			{#each shown as [tag, taste] (tag)}
				<TasteTag name={tag} {taste} mine={kinks.includes(tag)} />
			{/each}
		</div>
	{/if}
	<div class="flex items-center gap-2">
		{#if kinks.length > 0 && shown.length > 0}
			<span class="flex-1 text-sm text-muted-foreground">
				{t("added.private.taste.shared", {
					liked: formatInteger(likedOf({ kinks, tastes }).length),
					total: formatInteger(kinks.length),
				})}
			</span>
		{/if}
		<Button variant="ghost" size="sm" onclick={() => (editing = true)}>
			<PlusIcon weight="bold" />
			{shown.length > 0
				? t("added.private.taste.change")
				: t("added.private.taste.add")}
		</Button>
	</div>
</section>
<TastesSheet {name} {tastes} {onChange} bind:open={editing} />
