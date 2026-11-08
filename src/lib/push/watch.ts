import { getCurrentWindow } from "@tauri-apps/api/window";
import { goto } from "$app/navigation";

import { registerPushToken } from "#lib/api/settings/account.ts";
import { onSignOut } from "#lib/api/sign-out.ts";
import { isDesktopPlatform, isIosPlatform } from "#lib/platform/os.ts";
import { onWindowReturn } from "#lib/platform/window-focus.ts";
import { loadNotificationCategories } from "./categories.svelte";
import { watchChatWithdrawals } from "./chat-withdrawals";
import { routeForDeeplink } from "./deeplink";
import { fastDeliveryDead } from "./delivery-dead";
import { fallBackToSlow } from "./delivery.svelte";
import {
	inFastMode,
	mintPushToken,
	notificationsEnabled,
	pushAvailableHere,
	takePushDeeplink,
	watchPush,
} from "./index";
import { reconcileNotifications } from "./notifications.svelte";
import { whileOpeningPushDeeplink } from "./opening-deeplink";
import { recheckReadsWhileAway, resyncWhileShown } from "./read-sync";
import { forgetPushRegistration } from "./teardown";

export async function startPushWatch(): Promise<void> {
	if (!pushAvailableHere()) return;
	onSignOut(releaseRegistration);
	await watchChatWithdrawals();
	await watchPush(({ deeplinkPending, tokenChanged }) => {
		if (deeplinkPending) void openPendingDeeplink();
		if (tokenChanged) void syncPushToken({ rotated: true });
	});
	await openPendingDeeplink();
	await reconcileNotifications();
	await loadNotificationCategories();
	await syncPushToken({ rotated: false });
	if (isIosPlatform()) {
		// iOS has no window focus, so coming back to the app is the signal
		onWindowReturn(recheck);
		recheckReadsWhileAway();
		return;
	}
	if (!isDesktopPlatform()) return;
	await recheckWhenFocused();
	recheckReadsWhileAway();
}

function recheck(): void {
	// A tap that woke the app while its page was suspended may have been
	// signalled to a page that was not running, so ask for it again on return.
	void openPendingDeeplink();
	void reconcileNotifications();
	void loadNotificationCategories();
	void resyncWhileShown();
}

function recheckWhenFocused(): Promise<() => void> {
	return getCurrentWindow().onFocusChanged(({ payload: focused }) => {
		if (focused) recheck();
	});
}

async function releaseRegistration(): Promise<void> {
	if (await notificationsEnabled().catch(() => false))
		await forgetPushRegistration();
}

function openPendingDeeplink(): Promise<void> {
	return whileOpeningPushDeeplink(async () => {
		const deeplink = await takePushDeeplink().catch(() => null);
		const route = deeplink === null ? null : routeForDeeplink(deeplink);
		if (!route) return;
		await goto(route).catch((error: unknown) => {
			console.error("Failed to open the push notification", error);
		});
	});
}

async function syncPushToken({ rotated }: { rotated: boolean }): Promise<void> {
	if (!(await notificationsEnabled().catch(() => false))) return;
	if (!(await inFastMode())) return;
	try {
		await registerPushToken(await mintPushToken());
	} catch (error) {
		console.error("Failed to register the push token", error);
		if (rotated || (await fastDeliveryDead(error)))
			await fallBackToSlow({ error });
	}
}
