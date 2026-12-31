<script lang="ts">
	import { onMount, type Snippet, untrack } from "svelte";

	import { keepInSync, sharedFolder } from "#lib/archive/sync.svelte.ts";
	import { watchArrivedFiles } from "#lib/archive/incoming.svelte.ts";
	import { trackScreenSnapshots } from "#lib/components/navigation/stack/screen-snapshots.svelte.ts";
	import ScreenStack from "#lib/components/navigation/stack/ScreenStack.svelte";
	import MediaDropOverlay from "#lib/components/shared/MediaDropOverlay.svelte";
	import { followMeets } from "#lib/health/reminders.svelte.ts";
	import { listenForMedia } from "#lib/platform/media-intake.svelte.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import { savedProfiles } from "#lib/saved-profiles/saved-profiles.svelte.ts";
	import { nativeVaultStore } from "#lib/vault/store.ts";
	import { vaultSettings } from "#lib/vault/vault.svelte.ts";
	import { appLock } from "#mymeets/lock.svelte.ts";
	import { followLinks } from "#mymeets/links.svelte.ts";
	import Locked from "#mymeets/Locked.svelte";
	import OpenHim from "#mymeets/OpenHim.svelte";
	import { sendReminders } from "#mymeets/reminders.svelte.ts";
	import Start from "#mymeets/Start.svelte";

	let { children }: { children: Snippet } = $props();

	trackScreenSnapshots();

	$effect(() => keepInSync());
	$effect(() => untrack(() => sendReminders()));
	$effect(() => untrack(() => followMeets()));
	$effect(() => untrack(() => watchArrivedFiles()));
	$effect(() => untrack(() => followLinks()));
	$effect(() => listenForMedia());

	let ready = $state(false);
	onMount(() => {
		savedProfiles.load().catch((error: unknown) => console.error(error));
		// What is open stays out of the app switcher, unless he wants it there.
		nativeVaultStore
			.cover(vaultSettings().cover)
			.catch((error: unknown) => console.error(error));
		Promise.allSettled([sharedFolder.load(), privateHistory.check()]).then(
			() => (ready = true),
			() => undefined,
		);
		const watch = () => {
			if (document.visibilityState === "hidden") appLock.left();
			else appLock.cameBack();
		};
		document.addEventListener("visibilitychange", watch);
		return () => document.removeEventListener("visibilitychange", watch);
	});

	const starting = $derived(
		sharedFolder.needsCode ||
			privateHistory.phase === "new" ||
			privateHistory.phase === "keyLost",
	);
</script>

{#if !ready}
	<div class="fixed inset-0 bg-background"></div>
{:else if starting && !appLock.open}
	<Start />
{:else if !appLock.open}
	<Locked />
{:else}
	<ScreenStack>
		{@render children()}
	</ScreenStack>
	<OpenHim />
	<MediaDropOverlay />
{/if}
