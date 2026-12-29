<script lang="ts">
	import MinusIcon from "phosphor-svelte/lib/MinusIcon";
	import PlusIcon from "phosphor-svelte/lib/PlusIcon";

	import { Button } from "#lib/components/ui/button/index.ts";
	import { formatInteger } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";

	let {
		label,
		value,
		min = 0,
		max = 999,
		step = 1,
		text,
		onChange,
	}: {
		label: string;
		value: number;
		min?: number;
		max?: number;
		step?: number;
		/** With its unit. */
		text?: string;
		onChange: (value: number) => void;
	} = $props();
	const to = (next: number) => onChange(Math.min(max, Math.max(min, next)));
</script>

<div role="group" aria-label={label} class="flex min-h-13 items-center gap-2">
	<span class="min-w-0 flex-1 font-medium">{label}</span>
	<Button
		variant="ghost"
		size="icon-lg"
		class="bg-background"
		aria-label="{t('added.health.medicine.fewer')}, {label}"
		disabled={value <= min}
		onclick={() => to(value - step)}
	>
		<MinusIcon weight="bold" />
	</Button>
	<span class="min-w-14 text-center font-semibold" aria-live="polite">
		{text ?? formatInteger(value)}
	</span>
	<Button
		variant="ghost"
		size="icon-lg"
		class="bg-background"
		aria-label="{t('added.health.medicine.more')}, {label}"
		disabled={value >= max}
		onclick={() => to(value + step)}
	>
		<PlusIcon weight="bold" />
	</Button>
</div>
