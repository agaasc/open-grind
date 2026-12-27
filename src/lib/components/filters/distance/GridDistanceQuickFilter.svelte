<script lang="ts">
	import { untrack } from "svelte";

	import { preferencesSnapshot } from "#lib/app-data/preferences.svelte.ts";
	import FilterDrawer from "#lib/components/filters/FilterDrawer.svelte";
	import type { GridDistance } from "#lib/grid/distance-filter.ts";
	import { t } from "#lib/i18n/index.ts";
	import {
		closestMaxDistanceStep,
		DEFAULT_MAX_DISTANCE_STEP,
		maxDistanceMetres,
	} from "./distance-steps";
	import GridDistanceFields from "./GridDistanceFields.svelte";

	let {
		open = $bindable(),
		limit,
		onapply,
	}: {
		open: boolean;
		limit: GridDistance | null;
		onapply: (limit: GridDistance | null) => void;
	} = $props();

	const units = $derived(preferencesSnapshot().units);

	let enabled = $state(false);
	let step = $state(DEFAULT_MAX_DISTANCE_STEP);
	let hidden = $state(false);

	$effect(() => {
		if (!open) return;
		untrack(() => {
			// Who opens this without a limit wants to set one.
			enabled = true;
			hidden = limit?.hidden ?? false;
			step =
				limit === null
					? DEFAULT_MAX_DISTANCE_STEP
					: closestMaxDistanceStep({ metres: limit.metres, units });
		});
	});
</script>

<FilterDrawer
	bind:open
	bind:enabled
	title={t("common.filters.distance.label")}
	switchLabel={t("common.filters.distance.a11y.toggle")}
	onreset={() => {
		enabled = false;
		hidden = false;
		step = DEFAULT_MAX_DISTANCE_STEP;
	}}
	onapply={() =>
		onapply(
			enabled
				? { metres: maxDistanceMetres({ step, units }), hidden }
				: null,
		)}
>
	<GridDistanceFields
		bind:step={
			() => step,
			(next: number) => {
				enabled = true;
				step = next;
			}
		}
		bind:hidden
	/>
</FilterDrawer>
