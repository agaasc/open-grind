<script lang="ts">
	import "@fontsource-variable/ibm-plex-sans/wght.css";
	import "@fontsource-variable/ibm-plex-sans/wght-italic.css";

	import "../../layout.css";
	import { PUBLIC_TEST_INSETS } from "$app/env/public";
	import IconContext from "phosphor-svelte/lib/IconContext";
	import { onMount, type Snippet } from "svelte";
	import { Toaster } from "svelte-sonner";

	import { applyAccent } from "#lib/appearance/accent.ts";
	import { hydrateBackdropCompositing } from "#lib/blur/compositing.svelte.ts";
	import { applyBackdropBlurQuality } from "#lib/blur/quality.svelte.ts";
	import BackdropBlurFilters from "#lib/components/shared/BackdropBlurFilters.svelte";
	import { t } from "#lib/i18n/index.ts";
	import { blockNativeMenu } from "#lib/platform/block-native-menu.ts";
	import { blockZoom } from "#lib/platform/block-zoom.ts";
	import { trackHoverPointer } from "#lib/platform/hover-pointer.ts";
	import { keepLinksInApp } from "#lib/platform/in-app-links.ts";
	import {
		installNativeInsets,
		type NativeInsets,
	} from "#lib/platform/native-insets.ts";
	import { revealKeyboardFocus } from "#lib/platform/reveal-keyboard-focus.ts";
	import { installScreenReaderWatch } from "#lib/platform/screen-reader.svelte.ts";
	import { installScrollGestureBridge } from "#lib/platform/scroll-gesture.ts";
	import { applySoftKeyboardLayout } from "#lib/platform/soft-keyboard.svelte.ts";
	import { installSystemBack } from "#lib/platform/system-back-gesture.svelte.ts";
	import { followSystemTextSize } from "#lib/platform/system-text-size.ts";
	import { recordHistory } from "#lib/util/history-log.svelte.ts";
	import {
		bottomBlurBarClearance,
		bottomChromeClearance,
	} from "#lib/util/screen-chrome.svelte.ts";
	import { ACCENT } from "#mymeets/look.ts";

	let { children }: { children?: Snippet } = $props();

	const TEST_INSETS: NativeInsets = {
		...{ top: 64, bottom: 64, left: 0, right: 0, ime: false },
	};

	recordHistory();
	applyAccent(ACCENT);

	onMount(() => {
		installScrollGestureBridge();
		installNativeInsets({
			fallback: PUBLIC_TEST_INSETS ? TEST_INSETS : undefined,
		});
		installSystemBack();
		installScreenReaderWatch();
		hydrateBackdropCompositing().catch((error: unknown) =>
			console.error(error),
		);
		const releases = [
			blockZoom(),
			blockNativeMenu(),
			trackHoverPointer(),
			keepLinksInApp(),
			revealKeyboardFocus(),
			followSystemTextSize(),
		];
		return () => releases.forEach((release) => release());
	});

	$effect(() => {
		applyBackdropBlurQuality();
	});
	$effect(() => {
		applySoftKeyboardLayout();
	});

	const offset = $derived({
		top: "calc(var(--safe-area-top) + 0.5rem)",
		bottom: `calc(max(var(--safe-area-bottom), ${bottomChromeClearance()}px, ${bottomBlurBarClearance()}px) + 0.5rem)`,
		...{ left: "1rem", right: "1rem" },
	});
</script>

<svelte:head>
	<title>MyMeets</title>
</svelte:head>
{#each ["top-0", "bottom-0"] as edge (edge)}
	<div
		data-slot="safe-area-strip"
		class={["fixed inset-x-0 z-safe-area bg-background/50", edge]}
		style:height="var(--safe-area-{edge === 'top-0' ? 'top' : 'bottom'})"
	></div>
{/each}
<BackdropBlurFilters />
<IconContext values={{ "aria-hidden": true }}>
	<div data-slot="toast-host" class="contents">
		<Toaster
			position="bottom-center"
			{offset}
			mobileOffset={offset}
			toastOptions={{ class: "toast" }}
			closeButton
			expand
			containerAriaLabel={t("shell.toaster.a11y.region")}
			closeButtonAriaLabel={t("shell.toaster.a11y.close")}
		/>
	</div>
	{@render children?.()}
</IconContext>
