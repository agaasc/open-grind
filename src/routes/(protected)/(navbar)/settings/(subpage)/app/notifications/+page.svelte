<script lang="ts">
	import { isIosPlatform } from "#lib/platform/os.ts";
	import { pushAvailableHere } from "#lib/push/index.ts";
	import { offersDeliveryModes } from "#lib/push/notification-state.svelte.ts";
	import PreferenceSwitchSetting from "../PreferenceSwitchSetting.svelte";
	import KeepAliveDiagnostics from "./KeepAliveDiagnostics.svelte";
	import NotificationCategoriesSetting from "./NotificationCategoriesSetting.svelte";
	import NotificationMasterSetting from "./NotificationMasterSetting.svelte";
	import NotificationModeSetting from "./NotificationModeSetting.svelte";
</script>

{#if pushAvailableHere()}
	<NotificationMasterSetting />
	{#if offersDeliveryModes()}
		<NotificationModeSetting />
	{/if}
	<NotificationCategoriesSetting />
	{#if isIosPlatform()}
		<PreferenceSwitchSetting
			preference="keepAliveInBackground"
			title="Keep running in background"
			description="Experimental. Uses a low-accuracy location watch so iOS keeps the app running and notifications arrive. Shows the location indicator and uses more battery. Needs location access while using the app."
		/>
		<KeepAliveDiagnostics />
	{/if}
{:else}
	<p
		class="fixed inset-y-0 right-[calc(1rem+var(--safe-area-right))] left-[calc(1rem+var(--safe-area-left))] m-auto size-fit text-center text-sm text-balance text-muted-foreground"
	>
		Notifications are not supported on this platform yet.
	</p>
{/if}
