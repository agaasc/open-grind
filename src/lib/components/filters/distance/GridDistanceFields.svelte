<script lang="ts">
	import { preferencesSnapshot } from "#lib/app-data/preferences.svelte.ts";
	import { Label } from "#lib/components/ui/label/index.ts";
	import { Switch } from "#lib/components/ui/switch/index.ts";
	import { t } from "#lib/i18n/index.ts";
	import { maxDistanceLabel } from "./distance-steps";
	import DistanceFilterSlider from "./DistanceFilterSlider.svelte";

	let {
		step = $bindable(),
		hidden = $bindable(),
	}: { step: number; hidden: boolean } = $props();

	const id = $props.id();
	const units = $derived(preferencesSnapshot().units);
</script>

<div class="w-full py-1 text-center text-2xl font-semibold">
	{maxDistanceLabel({ step, units })}
</div>
<DistanceFilterSlider bind:value={step} />
<Label for={id} class="flex min-h-17 items-center gap-3 pt-3">
	<span class="flex min-w-0 flex-1 flex-col gap-1">
		<span>{t("added.distance.hidden")}</span>
		<span class="text-sm font-normal text-muted-foreground">
			{t("added.distance.hiddenNote")}
		</span>
	</span>
	<Switch {id} bind:checked={hidden} />
</Label>
