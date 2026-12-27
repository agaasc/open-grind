<script lang="ts">
	import { Input } from "#lib/components/ui/input/index.ts";

	let {
		code = $bindable(),
		label,
		focused = false,
	}: { code: string; label: string; focused?: boolean } = $props();
</script>

<div class="relative w-24 shrink-0">
	<span
		aria-hidden="true"
		class="pointer-events-none absolute inset-y-0 start-3 flex items-center text-muted-foreground"
	>
		+
	</span>
	<Input
		class="ps-7"
		inputmode="numeric"
		autocomplete="off"
		maxlength={5}
		aria-label={label}
		data-autofocus={focused || undefined}
		bind:value={
			() => code,
			(typed: string) =>
				(code = typed.replace(/\D/g, "").replace(/^0+/, "").slice(0, 3))
		}
	/>
</div>
