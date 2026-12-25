<script lang="ts">
	let {
		label,
		value,
		min = 0,
		max,
		background,
		onMove,
		onSettle,
	}: {
		label: string;
		value: number;
		min?: number;
		max: number;
		background: string;
		onMove: (value: number) => void;
		onSettle: () => void;
	} = $props();
</script>

<label class="flex flex-col gap-2 px-1">
	<span class="text-sm text-muted-foreground">{label}</span>
	<input
		type="range"
		data-vaul-no-drag
		{min}
		{max}
		{value}
		style:background
		oninput={({ currentTarget }) => onMove(currentTarget.valueAsNumber)}
		onchange={onSettle}
	/>
</label>

<style>
	input {
		-webkit-appearance: none;
		appearance: none;
		width: 100%;
		height: 1.75rem;
		border-radius: 1rem;
		touch-action: pan-y;
	}

	input::-webkit-slider-thumb {
		-webkit-appearance: none;
		appearance: none;
		width: 2.125rem;
		height: 2.125rem;
		border: 3px solid var(--background);
		border-radius: 50%;
		background: var(--foreground);
	}
</style>
