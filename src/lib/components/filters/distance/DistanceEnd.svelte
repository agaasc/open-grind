<script lang="ts">
	import { preferencesSnapshot } from "#lib/app-data/preferences.svelte.ts";
	import {
		closestMaxDistanceStep,
		MAX_DISTANCE_STEPS,
		maxDistanceMetres,
	} from "#lib/components/filters/distance/distance-steps.ts";
	import { Button } from "#lib/components/ui/button/index.ts";
	import type { GridDistance } from "#lib/grid/distance-filter.ts";
	import { formatNumber } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";

	let {
		limit,
		empty,
		onchange,
	}: {
		limit: GridDistance;
		empty: boolean;
		onchange: (limit: GridDistance | null) => void;
	} = $props();

	const units = $derived(preferencesSnapshot().units);
	const step = $derived(
		closestMaxDistanceStep({ metres: limit.metres, units }),
	);
	const far = (value: number) =>
		formatNumber({
			value,
			preset: units === "imperial" ? "radiusMiles" : "radiusKilometers",
		});
	const label = $derived(far(step));
	const further = $derived(MAX_DISTANCE_STEPS.find((next) => next > step));
</script>

<div
	class="flex flex-col items-center gap-3 px-4 pt-6 pb-22 text-center"
	data-slot="distance-end"
>
	<p class="text-muted-foreground" role="status">
		{empty
			? t("added.distance.nobody", { distance: label })
			: t("added.distance.everyone", { distance: label })}
	</p>
	<div class="flex flex-wrap justify-center gap-2">
		{#if further !== undefined}
			<Button
				variant="secondary"
				onclick={() =>
					onchange({
						...limit,
						metres: maxDistanceMetres({ step: further, units }),
					})}
			>
				{t("added.distance.further", {
					distance: far(further),
				})}
			</Button>
		{/if}
		<Button variant="outline" onclick={() => onchange(null)}>
			{t("added.distance.noLimit")}
		</Button>
	</div>
</div>
