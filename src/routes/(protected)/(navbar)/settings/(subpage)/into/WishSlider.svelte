<script lang="ts">
	import { Slider } from "#lib/components/ui/slider/index.ts";
	import { t } from "#lib/i18n/index.ts";
	import { levelNames } from "#lib/meets/match.svelte.ts";
	import { DONT_CARE } from "#lib/private-history/words.ts";

	let {
		name,
		level,
		onChange,
	}: { name: string; level: number; onChange: (level: number) => void } =
		$props();

	/** While it is moved, so that not every step is saved. */
	let moving = $state<number | null>(null);
	const shown = $derived(moving ?? level);
	const COLORS = [
		"text-red-300",
		"text-red-200",
		"text-muted-foreground",
		"text-primary",
		"text-primary",
	];
</script>

<div class="flex flex-col gap-2.5 py-1.5" data-slot="wish">
	<div class="flex items-baseline gap-2">
		<span class="min-w-0 flex-1 font-medium">{name}</span>
		<span
			class={[
				"text-sm",
				shown === 0 || shown === 4 ? "font-semibold" : "",
				COLORS[shown],
			]}
		>
			{t(levelNames[shown]!)}
		</span>
	</div>
	<Slider
		type="single"
		min={0}
		max={4}
		step={1}
		thumbLabels={[name]}
		thumbValueTexts={[t(levelNames[shown]!)]}
		class={shown === DONT_CARE ? "opacity-60" : ""}
		bind:value={() => shown, (next: number) => (moving = next)}
		onValueCommit={(next: number) => {
			moving = null;
			if (next !== level) onChange(next);
		}}
	/>
</div>
