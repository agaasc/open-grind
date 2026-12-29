<script lang="ts">
	import { Input } from "#lib/components/ui/input/index.ts";
	import { fromDayText, toDayText } from "#lib/health/days.ts";

	let {
		label,
		value,
		optional = false,
		max,
		onChange,
	}: {
		label: string;
		/** The start of the day. */
		value: number | null;
		optional?: boolean;
		max?: number;
		onChange: (value: number | null) => void;
	} = $props();
	const id = $props.id();

	function set(text: string) {
		const day = fromDayText(text);
		if (day !== null || optional) onChange(day);
	}
</script>

<div class="flex min-h-13 items-center gap-3">
	<label for={id} class="min-w-0 flex-1 font-medium">{label}</label>
	<Input
		{id}
		type="date"
		class="w-40 appearance-none bg-background text-end"
		max={max === undefined ? undefined : toDayText(max)}
		bind:value={() => toDayText(value), set}
	/>
</div>
