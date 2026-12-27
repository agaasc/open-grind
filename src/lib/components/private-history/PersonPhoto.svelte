<script lang="ts">
	import type { ClassValue } from "svelte/elements";

	import { privateMediaUrl } from "#lib/private-history/media.ts";
	import type { Person } from "#lib/private-history/model.ts";
	import UserAvatar from "#lib/components/profile/UserAvatar.svelte";

	let {
		name,
		photo,
		own = null,
		class: className = "size-11",
	}: {
		name: string;
		photo: string | null;
		own?: Person | null;
		class?: ClassValue;
	} = $props();

	/** The chosen one, the Grindr one, or else the first of his album. */
	const cover = $derived(
		own?.media.find(({ id }) => id === own.picture) ??
			(photo === null
				? own?.media.find(({ type }) => type === "photo")
				: undefined),
	);
	const letter = $derived([...name.trim()][0]?.toUpperCase() ?? "");
</script>

<div class={["shrink-0 overflow-hidden rounded-full", className]}>
	{#if cover}
		<img
			src={privateMediaUrl({ id: cover.id, small: true })}
			alt=""
			class="size-full object-cover"
		/>
	{:else if photo === null && letter !== ""}
		<div
			aria-hidden="true"
			translate="no"
			class="flex size-full items-center justify-center bg-secondary text-lg font-semibold"
		>
			{letter}
		</div>
	{:else}
		<UserAvatar
			mediaHash={photo}
			profileId={own?.profileId}
			class="size-full"
		/>
	{/if}
</div>
