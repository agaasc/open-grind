<script lang="ts">
	import { formatInteger } from "#lib/i18n/format.ts";
	import { allExtras } from "#lib/extras/model.ts";
	import { anyExtra, extra, isOriginal } from "#lib/extras/extras.svelte.ts";
	import { page } from "$app/state";
	import ArrowSquareOutIcon from "phosphor-svelte/lib/ArrowSquareOutIcon";
	import CaretRightIcon from "phosphor-svelte/lib/CaretRightIcon";
	import type { IconComponentProps } from "phosphor-svelte";

	import { chatCache } from "#lib/chat-cache/chat-cache.svelte.ts";
	import {
		cacheProgress,
		describeCacheProgress,
		describeCacheSize,
	} from "#lib/chat-cache/describe.ts";
	import * as Item from "#lib/components/ui/item/index.ts";
	import Link from "#lib/components/ui/link/Link.svelte";
	import { Progress } from "#lib/components/ui/progress/index.ts";
	import { hapticsAvailable } from "#lib/haptics.ts";
	import { type PlainMessageKey, t } from "#lib/i18n/index.ts";
	import { keepAliveOffered } from "#lib/keep-alive/allowed.ts";
	import { currentPlatform } from "#lib/platform/os.ts";
	import { helperState } from "#lib/push/helper.ts";
	import { deliversDirectlyOnIos } from "#lib/push/ios-delivery.svelte.ts";
	import { RovingFocusState } from "#lib/util/roving-focus-state.svelte.ts";
	import LanguageSetting from "./LanguageSetting.svelte";
	import { updateSettingsOffered } from "./updates/update-settings-offered";

	const rowId = $props.id();

	let helperApplies = $state(false);

	$effect(() => {
		switch (currentPlatform()) {
			case "ios":
				helperState()
					.then((state) => {
						helperApplies = state !== "notApplicable";
					})
					.catch(() => {
						helperApplies = false;
					});
				return;
			case "android":
			case "macos":
			case "windows":
			case "linux":
				return;
		}
	});

	const notificationsDescription = $derived.by((): PlainMessageKey | null => {
		switch (currentPlatform()) {
			case "android":
				return "settings.app.sectionDescriptions.notifications.android";
			case "macos":
			case "windows":
			case "linux":
				return "settings.app.sectionDescriptions.notifications.desktop";
			case "ios":
				if (deliversDirectlyOnIos()) {
					return "settings.app.sectionDescriptions.notifications.android";
				}
				return helperApplies
					? "settings.notifications.helper.title"
					: null;
		}
	});

	const securityDescription = $derived.by((): PlainMessageKey => {
		switch (currentPlatform()) {
			case "android":
			case "macos":
			case "windows":
			case "linux":
				return "settings.app.sectionDescriptions.security.iconAndName";
			case "ios":
				return "settings.app.sectionDescriptions.security.iconOnly";
		}
	});

	const LANGUAGE = "/settings/app/language";
	const PRIVACY_POLICY = "https://opengrind.org/privacy";
	const CREDITS = "/settings/app/credits";

	const CHAT_CACHE = "/settings/app/chat-cache";
	const cache = $derived(chatCache());
	const cacheDescription = $derived.by(() => {
		if (cache === null) return t("added.chatCache.phase.off");
		const progress = describeCacheProgress(cache);
		return cache.sizeBytes === null
			? progress
			: t("added.chatCache.row", {
					progress,
					size: describeCacheSize(cache.sizeBytes),
				});
	});

	const subscreens = $derived([
		{
			title: t("settings.app.sections.display"),
			description: hapticsAvailable()
				? t("settings.app.sectionDescriptions.display.withHaptics")
				: t("settings.app.sectionDescriptions.display.withoutHaptics"),
			href: "/settings/app/display",
		},
		...(notificationsDescription === null
			? []
			: [
					{
						title: t("settings.subpage.titles.notifications"),
						description: t(notificationsDescription),
						href: "/settings/app/notifications",
					},
				]),
		{
			title: t("settings.app.sections.privacy"),
			description: t("settings.app.sectionDescriptions.privacy"),
			href: "/settings/app/privacy",
		},
		{
			title: t("settings.app.sections.security"),
			description: t(securityDescription),
			href: "/settings/app/security",
		},
		...(extra("chatCache")
			? [
					{
						title: t("added.chatCache.title"),
						description: cacheDescription,
						href: CHAT_CACHE,
					},
				]
			: []),
		...(extra("phones")
			? [
					{
						title: t("added.phones.title"),
						description: t("added.phones.row"),
						href: "/settings/app/phone-numbers",
					},
				]
			: []),
		...(extra("details")
			? [
					{
						title: t("added.names.title"),
						description: t("added.names.row"),
						href: "/settings/app/names",
					},
				]
			: []),
		...(extra("chatDetails")
			? [
					{
						title: t("added.chatDetails.title"),
						description: t("added.chatDetails.row"),
						href: "/settings/app/chat-details",
					},
				]
			: []),
		...(extra("savedProfiles")
			? [
					{
						title: t("added.savedProfiles.title"),
						description: t("added.savedProfiles.menu"),
						href: "/settings/app/saved-profiles",
					},
				]
			: []),
		...(anyExtra("backup", "sync", "favorites", "oldChats")
			? [
					{
						title: t("added.archive.title"),
						description: t("added.archive.row"),
						href: "/settings/app/backup",
					},
				]
			: []),
		...(keepAliveOffered() && extra("background")
			? [
					{
						title: t("added.keepAlive.title"),
						description: t("added.keepAlive.row"),
						href: "/settings/app/background",
					},
				]
			: []),
		{
			title: t("added.extras.title"),
			description: isOriginal()
				? t("added.extras.rowOriginal")
				: t("added.extras.row", {
						on: formatInteger(allExtras.filter(extra).length),
						total: formatInteger(allExtras.length),
					}),
			href: "/settings/app/extras",
		},
		...(updateSettingsOffered()
			? [
					{
						title: t("settings.app.sections.updates"),
						href: "/settings/app/updates",
					},
				]
			: []),
	]);
	const keys = $derived([
		LANGUAGE,
		...subscreens.map(({ href }) => href),
		PRIVACY_POLICY,
		CREDITS,
	]);

	const links = new RovingFocusState({
		keys: () => keys,
		orientation: "both",
		openerScope: page.url.pathname,
	});
</script>

{#snippet rowContent({
	title,
	description,
	id,
	trailingIcon: TrailingIcon = CaretRightIcon,
}: {
	title: string;
	description?: string;
	id?: string;
	trailingIcon?: import("svelte").Component<IconComponentProps>;
})}
	<Item.Content class="min-w-0">
		<Item.Title
			id={id && `${id}-title`}
			class="inline-block max-w-full min-w-0 truncate"
		>
			{title}
		</Item.Title>
		{#if description}
			<Item.Description id={id && `${id}-description`}>
				{description}
			</Item.Description>
		{/if}
	</Item.Content>
	<Item.Actions class="min-w-0">
		<TrailingIcon class="size-4 shrink-0" />
	</Item.Actions>
{/snippet}
{#snippet linkItem({
	title,
	description,
	href,
}: {
	title: string;
	description?: string;
	href: string;
})}
	{@const id = `${rowId}-${href.slice(href.lastIndexOf("/") + 1)}`}
	<Item.Root variant="outline">
		{#snippet child({ props })}
			<a
				{href}
				{...props}
				aria-labelledby="{id}-title"
				aria-describedby={description && `${id}-description`}
				{@attach links.item(href)}
			>
				{@render rowContent({ title, description, id })}
				{#if href === CHAT_CACHE && cache?.listed && cache.phase !== "done"}
					<Progress
						value={cacheProgress(cache).done}
						max={cache.found}
						class="h-1.5 basis-full"
						aria-hidden="true"
					/>
				{/if}
			</a>
		{/snippet}
	</Item.Root>
{/snippet}
<div class="contents" {@attach links.container}>
	<LanguageSetting {@attach links.item(LANGUAGE)} />
	<span role="separator"></span>
	{#each subscreens as subscreen (subscreen.href)}
		{@render linkItem(subscreen)}
	{/each}
	<span role="separator"></span>
	<Item.Root variant="outline">
		{#snippet child({ props })}
			<Link
				href={PRIVACY_POLICY}
				{...props}
				{@attach links.item(PRIVACY_POLICY)}
			>
				{@render rowContent({
					title: t("settings.app.privacyPolicy"),
					trailingIcon: ArrowSquareOutIcon,
				})}
			</Link>
		{/snippet}
	</Item.Root>
	{@render linkItem({
		title: t("settings.subpage.titles.credits"),
		href: CREDITS,
	})}
</div>
