<script lang="ts">
	import { PUBLIC_ENABLE_BLUR_EFFECTS } from "$app/env/public";

	import { matureContentCovered } from "#lib/components/mature-content/mature-content.ts";
	import MatureContentCover from "#lib/components/mature-content/MatureContentCover.svelte";
	import UserSilhouette from "#lib/components/profile/UserSilhouette.svelte";
	import MediaImage from "#lib/components/shared/MediaImage.svelte";
	import { ownFace } from "#lib/details/picture.ts";
	import { profileMediaUrl } from "#lib/util/media.ts";

	let {
		mediaHash,
		profileId = null,
		saved = null,
		own = false,
		class: className = "size-80",
		size = "md",
		onload,
	}: {
		mediaHash: string | null;
		/** Whose it is, for the picture that was chosen for him here. */
		profileId?: number | null | undefined;
		/** A copy on this device, which is there when the original is gone. */
		saved?: string | null;
		own?: boolean;
		class?: import("svelte/elements").ClassValue;
		size?: "md" | "lg" | "xl";
		onload?: (image: HTMLImageElement) => void;
	} = $props();

	const src = $derived(
		ownFace(profileId) ??
			saved ??
			(mediaHash ? profileMediaUrl({ mediaHash, size: "thumb" }) : null),
	);
	const covered = $derived(!own && matureContentCovered());
</script>

<div class={["relative", className]}>
	{#if src}
		<MediaImage
			{src}
			class="h-full w-full"
			imgClass={[
				"bg-neutral-600",
				{ "blur-2xl": PUBLIC_ENABLE_BLUR_EFFECTS },
			]}
			tone="photo"
			{size}
			loading="lazy"
			{onload}
		/>
		{#if covered}
			<MatureContentCover compact />
		{/if}
	{:else}
		<div class="flex size-full items-center justify-center bg-neutral-700">
			<UserSilhouette
				class={[
					"m-auto",
					{
						"size-1/2": size === "md",
						"size-3/5": size === "lg",
						"size-3/4": size === "xl",
					},
				]}
			/>
		</div>
	{/if}
</div>
