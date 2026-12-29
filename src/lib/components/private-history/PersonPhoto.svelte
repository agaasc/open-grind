<script lang="ts">
	import type { ClassValue } from "svelte/elements";

	import { ownFace } from "#lib/details/picture.ts";
	import { faceOf } from "#lib/private-history/face.svelte.ts";
	import { privateMediaUrl } from "#lib/private-history/media.ts";
	import type { Person } from "#lib/private-history/model.ts";
	import UserAvatar from "#lib/components/profile/UserAvatar.svelte";

	let {
		name,
		photo,
		own = null,
		profileId = own?.profileId ?? null,
		class: className = "size-11",
	}: {
		name: string;
		photo: string | null;
		own?: Person | null;
		profileId?: number | null;
		class?: ClassValue;
	} = $props();

	const face = $derived(faceOf({ person: own, profileId }));
	const hash = $derived(face.photo ?? photo);
	/** Neither a picture of ours nor one from Grindr. */
	const plain = $derived(
		hash === null && face.saved === null && ownFace(profileId) === null,
	);
	/** The chosen one, the Grindr one, or else the first of his album. */
	const cover = $derived(
		own?.media.find(({ id }) => id === own.picture) ??
			(plain
				? own?.media.find(({ type }) => type === "photo")
				: undefined),
	);
	const letter = $derived(
		[...(face.name || name).trim()][0]?.toUpperCase() ?? "",
	);
</script>

<div class={["shrink-0 overflow-hidden rounded-full", className]}>
	{#if cover}
		<img
			src={privateMediaUrl({ id: cover.id, small: true })}
			alt=""
			class="size-full object-cover"
		/>
	{:else if plain && letter !== ""}
		<div
			aria-hidden="true"
			translate="no"
			class="flex size-full items-center justify-center bg-secondary text-lg font-semibold"
		>
			{letter}
		</div>
	{:else}
		<UserAvatar
			mediaHash={hash}
			{profileId}
			saved={face.saved}
			class="size-full"
		/>
	{/if}
</div>
