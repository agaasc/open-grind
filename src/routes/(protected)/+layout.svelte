<script lang="ts">
	import { anyExtra, extra, isOriginal } from "#lib/extras/extras.svelte.ts";
	import { onMount, untrack } from "svelte";

	import SavedFromChats from "#lib/components/vault/SavedFromChats.svelte";
	import AskFastMode from "#lib/accounts/AskFastMode.svelte";
	import { preferencesLoaded } from "#lib/app-data/preferences.svelte.ts";
	import {
		chatCacheEnabled,
		startChatCache,
	} from "#lib/chat-cache/chat-cache.svelte.ts";
	import CommandCenter from "#lib/components/command-center/CommandCenter.svelte";
	import FillProfile from "#lib/components/private-history/FillProfile.svelte";
	import PrivateCover from "#lib/components/private-history/PrivateCover.svelte";
	import RefreshAnnouncements from "#lib/components/feedback/refresh/RefreshAnnouncements.svelte";
	import { trackScreenSnapshots } from "#lib/components/navigation/stack/screen-snapshots.svelte.ts";
	import ScreenStack from "#lib/components/navigation/stack/ScreenStack.svelte";
	import ChildSafetyBar from "#lib/components/report/ChildSafetyBar.svelte";
	import MediaDropOverlay from "#lib/components/shared/MediaDropOverlay.svelte";
	import { restoreStrandedLocation } from "#lib/entitlements/honduras-hold.ts";
	import { reopenAfterDisguiseRestart } from "#lib/platform/disguise.svelte.ts";
	import { startKeepingAccounts } from "#lib/socials/socials.svelte.ts";
	import { startSavedProfiles } from "#lib/saved-profiles/saved-profiles.svelte.ts";
	import { continueFavoritesTransfer } from "#lib/favorites-transfer/favorites-transfer.svelte.ts";
	import { watchArrivedFiles } from "#lib/archive/incoming.svelte.ts";
	import { keepInSync } from "#lib/archive/sync.svelte.ts";
	import { listenForKeyboardMedia } from "#lib/platform/keyboard-media.svelte.ts";
	import { listenForMedia } from "#lib/platform/media-intake.svelte.ts";
	import { startOnlineHeartbeat } from "#lib/presence/online-heartbeat.ts";
	import { locationFollower } from "#lib/location/follow-location.ts";
	import { keepAppAlive } from "#lib/keep-alive/keep-alive.svelte.ts";
	import { copyPhrases } from "#lib/phrases/phrases.svelte.ts";
	import { guardVault } from "#lib/vault/vault.svelte.ts";
	import { guardHealth } from "#lib/health/guard.svelte.ts";
	import { guardMeets } from "#lib/meets/guard.svelte.ts";
	import { meetsLock } from "#lib/meets/meets.svelte.ts";
	import { keepReminders } from "#lib/meets/reminders.svelte.ts";
	import { watchForMyMeets } from "#lib/mymeets/reminders.svelte.ts";
	import MyMeetsAsks from "#lib/mymeets/MyMeetsAsks.svelte";
	import { finishUpgrades } from "#lib/private-history/finish-upgrade.svelte.ts";
	import { followBlocks } from "#lib/private-history/follow-blocks.svelte.ts";
	import { guardPrivateHistory } from "#lib/private-history/private-history.svelte.ts";
	import { guardDeletedPages } from "#lib/util/deleted-pages.ts";
	import { retryBrokenMediaWhenOnline } from "#lib/util/media-retry-signals.ts";
	import { settingsTrail } from "./(navbar)/settings/(subpage)/subpage-routes";

	let {
		data,
		children,
	}: {
		data?: { ourProfileId: number };
		children: import("svelte").Snippet;
	} = $props();

	guardDeletedPages();
	trackScreenSnapshots();

	const ourProfileId = $derived(data?.ourProfileId ?? null);
	$effect(() => {
		const profileId = ourProfileId;
		if (profileId === null) return;
		if (!preferencesLoaded() || !chatCacheEnabled()) return;
		return untrack(() => startChatCache(profileId));
	});

	$effect(() => {
		const profileId = ourProfileId;
		if (profileId === null || !preferencesLoaded()) return;
		if (!extra("savedProfiles")) return;
		return untrack(() => startSavedProfiles(profileId));
	});

	$effect(() => {
		const profileId = ourProfileId;
		if (profileId === null || !preferencesLoaded()) return;
		if (!extra("socials")) return;
		return untrack(() => startKeepingAccounts(profileId));
	});

	$effect(() => {
		const profileId = ourProfileId;
		if (profileId === null || !extra("favorites")) return;
		return untrack(() => continueFavoritesTransfer(profileId));
	});

	$effect(() => {
		const profileId = ourProfileId;
		if (profileId === null || !preferencesLoaded()) return;
		if (!extra("phrases")) return;
		return untrack(() => copyPhrases(profileId));
	});

	$effect(() => guardPrivateHistory({ onShake: () => meetsLock.lock() }));
	$effect(() => untrack(() => guardMeets()));
	$effect(() =>
		preferencesLoaded() ? untrack(() => guardHealth()) : undefined,
	);
	$effect(() =>
		extra("meets") ? untrack(() => keepReminders()) : undefined,
	);
	$effect(() => (isOriginal() ? undefined : untrack(() => finishUpgrades())));
	$effect(() => {
		const profileId = ourProfileId;
		if (profileId === null || !extra("meets")) return;
		return untrack(() => followBlocks(profileId));
	});
	$effect(() => guardVault());
	$effect(() =>
		extra("myMeets")
			? untrack(() => watchForMyMeets())
			: undefined,
	);
	$effect(() => keepAppAlive());
	$effect(() =>
		extra("autoLocation") ? locationFollower.start() : undefined,
	);
	$effect(() => (extra("sync") ? keepInSync() : undefined));
	$effect(() =>
		anyExtra("backup", "favorites", "oldChats")
			? untrack(() => watchArrivedFiles())
			: undefined,
	);
	$effect(() => startOnlineHeartbeat());
	$effect(() => retryBrokenMediaWhenOnline());
	$effect(() => listenForMedia());
	$effect(() => listenForKeyboardMedia());

	onMount(() => {
		restoreStrandedLocation().catch((error: unknown) => {
			console.error("Could not move back from Honduras", error);
		});
		reopenAfterDisguiseRestart({ trail: settingsTrail }).catch(
			(error: unknown) => {
				console.error(
					"Could not reopen the discreet icon settings",
					error,
				);
			},
		);
	});
</script>

<ScreenStack>
	{@render children()}
</ScreenStack>
<PrivateCover />
{#if extra("meets")}
	<FillProfile />
{/if}
{#if ourProfileId !== null && extra("myMeets")}
	<MyMeetsAsks {ourProfileId} />
{/if}
{#if ourProfileId !== null && extra("accounts")}
	<AskFastMode />
{/if}
{#if extra("saveFromChats")}
	<SavedFromChats />
{/if}
<CommandCenter />
<ChildSafetyBar />
<MediaDropOverlay />
<RefreshAnnouncements />
