<script lang="ts">
	import { page } from "$app/state";
	import CalendarBlankIcon from "phosphor-svelte/lib/CalendarBlankIcon";
	import FlameIcon from "phosphor-svelte/lib/FlameIcon";
	import GearIcon from "phosphor-svelte/lib/GearIcon";
	import HeartbeatIcon from "phosphor-svelte/lib/HeartbeatIcon";
	import ImageIcon from "phosphor-svelte/lib/ImageIcon";

	import ProgressiveBlur from "#lib/components/shared/ProgressiveBlur.svelte";
	import { t } from "#lib/i18n/index.ts";
	import { softKeyboardShrinksPage } from "#lib/platform/soft-keyboard.svelte.ts";
	import { scrollTappedScreenToTop } from "#lib/platform/status-bar-tap.ts";
	import { bottomChrome } from "#lib/util/screen-chrome.svelte.ts";

	/** At the side of a wide screen, and at the bottom of any other. */
	let { side = false }: { side?: boolean } = $props();

	const TABS = [
		{ href: "/chat", name: "added.meets.tab", Icon: FlameIcon },
		{
			href: "/calendar",
			name: "added.mymeets.tabs.calendar",
			Icon: CalendarBlankIcon,
		},
		{ href: "/health", name: "added.health.tab", Icon: HeartbeatIcon },
		{ href: "/vault", name: "added.mymeets.tabs.vault", Icon: ImageIcon },
		{
			href: "/settings",
			name: "added.mymeets.tabs.settings",
			Icon: GearIcon,
		},
	] as const;
</script>

{#snippet tabs()}
	{#each TABS as { href, name, Icon } (href)}
		{@const current = page.url.pathname === href}
		<a
			{href}
			aria-current={current ? "page" : undefined}
			onclick={(event) => {
				if (!current) return;
				event.preventDefault();
				scrollTappedScreenToTop();
			}}
			class={[
				"flex min-h-13 min-w-0 flex-col items-center justify-center gap-0.5 rounded-full text-xs font-medium",
				side ? "w-19" : "flex-1",
				current ? "bg-[#16324f] text-primary" : "text-muted-foreground",
			]}
		>
			<Icon weight={current ? "fill" : "regular"} class="size-6" />
			<span class="max-w-full truncate">{t(name)}</span>
		</a>
	{/each}
{/snippet}

{#if side}
	<nav
		data-slot="navbar"
		aria-label={t("shell.navBar.a11y.navigation")}
		class="flex shrink-0 flex-col justify-center overflow-y-auto px-3"
	>
		<div
			class="flex flex-col gap-1 rounded-4xl bg-secondary p-1.5 shadow-lg"
		>
			{@render tabs()}
		</div>
	</nav>
{:else}
	<ProgressiveBlur
		data-slot="navbar"
		direction="bottomToTop"
		tag="nav"
		aria-label={t("shell.navBar.a11y.navigation")}
		class="fixed bottom-0 z-50 w-full px-3 pt-2 pb-fixed-nav"
		bgClass="bg-linear-to-t from-background to-transparent"
		hidden={softKeyboardShrinksPage()}
		{@attach bottomChrome}
	>
		<div
			class="mx-auto flex max-w-120 rounded-4xl bg-secondary p-1.5 shadow-lg"
		>
			{@render tabs()}
		</div>
	</ProgressiveBlur>
{/if}
