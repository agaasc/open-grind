<script lang="ts" generics="Value extends string">
	import { Toggle } from "#lib/components/ui/toggle/index.ts";

	let {
		label,
		options,
		selected,
		onToggle,
	}: {
		label: string;
		options: readonly { value: Value; name: string }[];
		selected: readonly Value[];
		onToggle: (value: Value) => void;
	} = $props();
</script>

<div role="group" aria-label={label} class="flex flex-wrap gap-2">
	{#each options as { value, name } (value)}
		<Toggle
			size="lg"
			class="bg-secondary aria-pressed:bg-primary aria-pressed:text-primary-foreground"
			bind:pressed={() => selected.includes(value), () => onToggle(value)}
		>
			{name}
		</Toggle>
	{/each}
</div>
