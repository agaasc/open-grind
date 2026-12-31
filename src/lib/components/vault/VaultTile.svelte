<script lang="ts">
	import CheckIcon from "phosphor-svelte/lib/CheckIcon";
	import PlayIcon from "phosphor-svelte/lib/PlayIcon";
	import VaultIcon from "phosphor-svelte/lib/VaultIcon";

	import { firstFrameSrc } from "#lib/util/media.ts";
	import { lookClass, photoLook } from "#lib/vault/look.svelte.ts";

	let {
		src,
		video = false,
		still = false,
		label,
		held = false,
		elsewhere = false,
		selected,
		disabled = false,
		onclick,
	}: {
		src: string;
		video?: boolean;
		/** The picture of a video, rather than the video itself. */
		still?: boolean;
		label: string;
		held?: boolean;
		/** Not one of the vault yet, so there is nothing to blur. */
		elsewhere?: boolean;
		/** Undefined while nothing is being selected. */
		selected?: boolean;
		disabled?: boolean;
		onclick: () => void;
	} = $props();

	const look = $derived(elsewhere ? "" : lookClass());
</script>

<button
	type="button"
	class="relative aspect-square w-full overflow-hidden rounded-xl bg-muted disabled:opacity-60"
	aria-label={label}
	aria-pressed={selected}
	{disabled}
	onclick={() =>
		selected === undefined && !elsewhere
			? photoLook.whenClear(onclick)
			: onclick()}
>
	{#if video && !still}
		<!-- svelte-ignore a11y_media_has_caption -->
		<video
			src={firstFrameSrc(src)}
			preload="metadata"
			muted
			playsinline
			class={["pointer-events-none size-full object-cover", look]}
		></video>
	{:else}
		<img
			{src}
			alt=""
			loading="lazy"
			draggable="false"
			class={["size-full object-cover", look]}
		/>
	{/if}
	{#if video}
		<PlayIcon
			weight="fill"
			class="absolute start-2 bottom-2 size-5 text-white drop-shadow-lg"
		/>
	{/if}
	{#if held}
		<span
			class="absolute start-1.5 top-1.5 rounded-full bg-black/80 p-1 text-primary"
		>
			<VaultIcon class="size-4.5" />
		</span>
	{/if}
	{#if selected !== undefined}
		<span
			class={[
				"absolute end-1.5 top-1.5 flex size-7 items-center justify-center rounded-full",
				selected
					? "bg-primary text-primary-foreground"
					: "border-2 border-white bg-black/45",
			]}
		>
			{#if selected}<CheckIcon weight="bold" class="size-4" />{/if}
		</span>
	{/if}
</button>
