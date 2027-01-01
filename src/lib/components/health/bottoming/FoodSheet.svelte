<script lang="ts">
	import { foodOf } from "#lib/health/bottoming.svelte.ts";
	import { t } from "#lib/i18n/index.ts";
	import HealthSheet from "../HealthSheet.svelte";

	let { open = $bindable() }: { open: boolean } = $props();
	const LISTS = [
		{ id: "good", title: "added.health.bottom.foodGood" },
		{ id: "skip", title: "added.health.bottom.foodSkip" },
		{ id: "fast", title: "added.health.bottom.foodFast" },
	] as const;
</script>

<HealthSheet bind:open title={t("added.health.bottom.food")}>
	{#each LISTS as { id, title } (id)}
		<section class="flex flex-col gap-2">
			<h3 class="px-1 text-sm font-semibold">{t(title)}</h3>
			<ul class="flex flex-wrap gap-2">
				{#each foodOf(id) as food (food)}
					<li
						class={[
							"rounded-full px-3.5 py-2 text-sm",
							id === "good" ? "bg-primary/15" : "bg-red-400/15",
						]}
					>
						{food}
					</li>
				{/each}
			</ul>
		</section>
	{/each}
	<p class="px-1 text-sm text-muted-foreground">
		{t("added.health.bottom.water")}
	</p>
</HealthSheet>
