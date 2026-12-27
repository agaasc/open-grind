<script lang="ts">
	import { extra, isOriginal } from "#lib/extras/extras.svelte.ts";
	import CaretRightIcon from "phosphor-svelte/lib/CaretRightIcon";

	import {
		MATURE_CONTENT_SETTING_ID,
		matureContentCovered,
	} from "#lib/components/mature-content/mature-content.ts";
	import * as Item from "#lib/components/ui/item/index.ts";
	import { hapticsAvailable } from "#lib/haptics.ts";
	import { t } from "#lib/i18n/index.ts";
	import { desktopEntryAvailable } from "#lib/platform/desktop-entry.svelte.ts";
	import PreferenceSwitchSetting from "../PreferenceSwitchSetting.svelte";
	import AppsMenuEntrySetting from "./AppsMenuEntrySetting.svelte";
	import BackdropBlurSetting from "./BackdropBlurSetting.svelte";
	import UnitsSetting from "./UnitsSetting.svelte";
</script>

{#if matureContentCovered()}
	<PreferenceSwitchSetting
		id={MATURE_CONTENT_SETTING_ID}
		preference="showMatureContent"
		title={t("settings.app.showMatureContent.title")}
		description={t("settings.app.showMatureContent.description")}
	/>
{/if}
{#if extra("color")}
	<Item.Root variant="outline">
		{#snippet child({ props })}
			<a href="/settings/app/color" {...props}>
				<Item.Content>
					<Item.Title>{t("added.accent.title")}</Item.Title>
					<Item.Description>{t("added.accent.row")}</Item.Description>
				</Item.Content>
				<Item.Actions>
					<span class="size-6 rounded-full bg-primary"></span>
					<CaretRightIcon class="size-4" />
				</Item.Actions>
			</a>
		{/snippet}
	</Item.Root>
{/if}
<UnitsSetting />
<BackdropBlurSetting />
{#if !isOriginal()}
	<PreferenceSwitchSetting
		preference="commandCenter"
		title={t("added.commands.title")}
		description={t("added.commands.description")}
	/>
{/if}
{#if hapticsAvailable()}
	<PreferenceSwitchSetting
		preference="hapticFeedback"
		title={t("settings.app.hapticFeedback.title")}
		description={t("settings.app.hapticFeedback.description")}
	/>
{/if}
{#if desktopEntryAvailable()}
	<AppsMenuEntrySetting />
{/if}
