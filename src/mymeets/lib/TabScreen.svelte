<script lang="ts">
	import type { Snippet } from "svelte";

	import {
		navBarRider,
		screenRoot,
	} from "#lib/components/navigation/stack/screen-root.ts";
	import { scrollsToTopOnStatusBarTap } from "#lib/platform/status-bar-tap.ts";
	import Tabs from "./Tabs.svelte";

	let {
		title,
		header,
		scrolls = true,
		children,
	}: {
		title: string;
		header?: Snippet;
		/** False for a page that scrolls by itself. */
		scrolls?: boolean;
		children: Snippet;
	} = $props();
</script>

<div
	{@attach screenRoot}
	class="fixed inset-0 flex flex-col bg-background pt-(--safe-area-top) px-safe data-raised:shadow-(--stack-edge)"
>
	<main class="mx-auto flex min-h-0 w-full max-w-160 flex-1 flex-col">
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
	<div class="contents" {@attach navBarRider}><Tabs /></div>
</div>
