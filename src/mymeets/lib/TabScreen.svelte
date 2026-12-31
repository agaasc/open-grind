<script lang="ts">
	import type { Snippet } from "svelte";

	import {
		navBarRider,
		screenRoot,
	} from "#lib/components/navigation/stack/screen-root.ts";
	import { scrollsToTopOnStatusBarTap } from "#lib/platform/status-bar-tap.ts";
	import Tabs from "./Tabs.svelte";
	import { wide } from "./wide";

	let {
		title,
		header,
		scrolls = true,
		side,
		children,
	}: {
		title: string;
		header?: Snippet;
		/** False for a page that scrolls by itself. */
		scrolls?: boolean;
		/** Beside the page while the screen is wide. */
		side?: Snippet;
		children: Snippet;
	} = $props();
</script>

<div
	{@attach screenRoot}
	class={[
		"fixed inset-0 flex bg-background pt-(--safe-area-top) px-safe data-raised:shadow-(--stack-edge)",
		wide.current ? "flex-row [--nav-clear:1rem]" : "flex-col",
	]}
>
	{#if wide.current}
		<div class="contents" {@attach navBarRider}><Tabs side /></div>
	{/if}
	<main
		class={[
			"flex min-h-0 min-w-0 flex-col",
			wide.current && side ? "w-98 shrink-0 border-e" : "w-full flex-1",
		]}
	>
		<h1 class="sr-only">{title}</h1>
		{#if scrolls}
			<div
				class="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-4 pb-nav-clear"
				{@attach scrollsToTopOnStatusBarTap}
			>
				{#if header}
					<div
						class="sticky top-0 z-10 -mx-4 flex shrink-0 items-center gap-1.5 bg-background/90 px-4 py-3 backdrop-blur-md"
					>
						{@render header()}
					</div>
				{/if}
				{@render children()}
			</div>
		{:else}
			{@render children()}
		{/if}
	</main>
	{#if wide.current && side}
		<div class="min-h-0 min-w-0 flex-1">{@render side()}</div>
	{/if}
	{#if !wide.current}
		<div class="contents" {@attach navBarRider}><Tabs /></div>
	{/if}
</div>
