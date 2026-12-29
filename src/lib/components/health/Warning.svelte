<script lang="ts">
	import WarningIcon from "phosphor-svelte/lib/WarningIcon";

	let { text }: { text: string } = $props();
</script>

<p
	role="status"
	class="flex items-center gap-3 rounded-2xl bg-red-400/15 px-4 py-3.5 font-semibold"
>
	<WarningIcon
		weight="fill"
		class="size-6 shrink-0 text-red-300"
		aria-hidden="true"
	/>
	{text}
</p>
