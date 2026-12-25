<script lang="ts">
	import type { ClassValue } from "svelte/elements";

	import UserAvatar from "#lib/components/profile/UserAvatar.svelte";

	let {
		name,
		photo,
		class: className = "size-11",
	}: { name: string; photo: string | null; class?: ClassValue } = $props();

	const letter = $derived([...name.trim()][0]?.toUpperCase() ?? "");
</script>

<div class={["shrink-0 overflow-hidden rounded-full", className]}>
	{#if photo === null && letter !== ""}
		<div
			aria-hidden="true"
			translate="no"
			class="flex size-full items-center justify-center bg-secondary text-lg font-semibold"
		>
			{letter}
		</div>
	{:else}
		<UserAvatar mediaHash={photo} class="size-full" />
	{/if}
</div>
