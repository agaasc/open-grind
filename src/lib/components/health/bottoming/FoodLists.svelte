<script lang="ts">
	import GrowingChips from "#lib/components/private-history/GrowingChips.svelte";
	import { act } from "#lib/health/act.ts";
	import { foodOf } from "#lib/health/bottoming.svelte.ts";
	import { changeAssistant } from "#lib/health/health.svelte.ts";
	import { t } from "#lib/i18n/index.ts";
	import HealthSheet from "../HealthSheet.svelte";

	/** A tap takes one off, the field adds one. */
	let { open = $bindable() }: { open: boolean } = $props();
	const LISTS = [
		{ id: "good", title: "added.health.bottom.foodGood" },
		{ id: "skip", title: "added.health.bottom.foodSkip" },
		{ id: "fast", title: "added.health.bottom.foodFast" },
	] as const;
</script>

<HealthSheet bind:open title={t("added.health.bottom.foodLists")}>
	{#each LISTS as { id, title } (id)}
		{@const list = foodOf(id)}
		<section class="flex flex-col gap-2">
			<h3 class="px-1 text-sm font-semibold">{t(title)}</h3>
			<GrowingChips
				label={t(title)}
				names={list}
				selected={list}
				onToggle={(food) =>
					act(
						changeAssistant({
							[id]: list.filter((one) => one !== food),
						}),
					)}
				onAdd={(food) =>
					act(changeAssistant({ [id]: [...list, food] }))}
			/>
		</section>
	{/each}
</HealthSheet>
