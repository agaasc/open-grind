<script lang="ts">
	import { Label } from "#lib/components/ui/label/index.ts";
	import { Switch } from "#lib/components/ui/switch/index.ts";

	let {
		label,
		checked,
		onChange,
	}: {
		label: string;
		checked: boolean;
		onChange: (checked: boolean) => void;
	} = $props();
</script>

<Label class="flex min-h-13 items-center gap-3 text-base font-medium">
	<span class="min-w-0 flex-1">{label}</span>
	<Switch bind:checked={() => checked, onChange} />
</Label>
