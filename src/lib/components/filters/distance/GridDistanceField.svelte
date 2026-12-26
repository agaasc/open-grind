<script lang="ts">
	import { preferencesSnapshot } from "#lib/app-data/preferences.svelte.ts";
	import { Checkbox } from "#lib/components/ui/checkbox/index.ts";
	import { Label } from "#lib/components/ui/label/index.ts";
	import type { GridDistance } from "#lib/grid/distance-filter.ts";
	import { t } from "#lib/i18n/index.ts";
	import FilterField from "../FilterField.svelte";
	import {
		closestMaxDistanceStep,
		DEFAULT_MAX_DISTANCE_STEP,
		maxDistanceLabel,
		maxDistanceMetres,
	} from "./distance-steps";
	import DistanceFilterSlider from "./DistanceFilterSlider.svelte";

	let { limit = $bindable() }: { limit: GridDistance | null } = $props();

	const uid = $props.id();
	const units = $derived(preferencesSnapshot().units);
	const step = $derived(
		limit === null
			? DEFAULT_MAX_DISTANCE_STEP
			: closestMaxDistanceStep({ metres: limit.metres, units }),
	);

	const upTo = (step: number): GridDistance => ({
		metres: maxDistanceMetres({ step, units }),
		hidden: limit?.hidden ?? false,
	});
</script>

<div class="inline-block w-full space-y-3">
	<FilterField>
		<Checkbox
			id="filters-distance-{uid}"
			bind:checked={
				() => limit !== null,
				(checked: boolean) => (limit = checked ? upTo(step) : null)
			}
		/>
		<Label for="filters-distance-{uid}">
			{t("common.filters.distance.label")}
		</Label>
		<span class="ml-auto min-w-0 truncate">
			{maxDistanceLabel({ step, units })}
		</span>
	</FilterField>
	<div class="ps-7">
		<DistanceFilterSlider
			bind:value={() => step, (next: number) => (limit = upTo(next))}
		/>
	</div>
</div>
