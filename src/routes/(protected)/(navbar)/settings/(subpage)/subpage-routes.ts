import type { SubpageRoute } from "#lib/components/shared/SubpageScreen.svelte";

export const SETTINGS = "/settings";

const base = "/(protected)/(navbar)/settings/(subpage)";

export const settingsSubpages: Readonly<Record<string, SubpageRoute>> = {
	[`${base}/account`]: {
		title: "settings.subpage.titles.account",
		back: "/settings",
	},
	[`${base}/account/privacy`]: {
		title: "settings.subpage.titles.privacy",
		back: "/settings/account",
	},
	[`${base}/account/blocked`]: {
		title: "settings.subpage.titles.blocked",
		back: "/settings/account",
	},
	[`${base}/account/hidden`]: {
		title: "settings.subpage.titles.hidden",
		back: "/settings/account",
	},
	[`${base}/albums`]: {
		title: "settings.subpage.titles.albums",
		back: "/settings",
		wide: true,
	},
	[`${base}/albums/new`]: {
		title: "settings.subpage.titles.newAlbum",
		back: "/settings/albums",
	},
	[`${base}/albums/[albumId]`]: {
		title: "settings.subpage.titles.editAlbum",
		back: "/settings/albums",
	},
	[`${base}/app`]: {
		title: "settings.subpage.titles.app",
		back: "/settings",
	},
	[`${base}/app/language`]: {
		title: "settings.subpage.titles.language",
		back: "/settings/app",
	},
	[`${base}/app/display`]: {
		title: "settings.app.sections.display",
		back: "/settings/app",
	},
	[`${base}/app/color`]: {
		title: "added.accent.title",
		back: "/settings/app/display",
	},
	[`${base}/app/notifications`]: {
		title: "settings.subpage.titles.notifications",
		back: "/settings/app",
	},
	[`${base}/app/privacy`]: {
		title: "settings.app.sections.privacy",
		back: "/settings/app",
	},
	[`${base}/app/security`]: {
		title: "settings.app.sections.security",
		back: "/settings/app",
	},
	[`${base}/app/discreet-icon`]: {
		title: "settings.app.discreetAppIcon.title",
		back: "/settings/app/security",
		wide: true,
	},
	[`${base}/app/chat-cache`]: {
		title: "added.chatCache.title",
		back: "/settings/app",
	},
	[`${base}/app/saved-profiles`]: {
		title: "added.savedProfiles.title",
		back: "/settings/app",
	},
	[`${base}/app/saved-profiles/settings`]: {
		title: "added.savedProfiles.settings",
		back: "/settings/app/saved-profiles",
	},
	[`${base}/app/phone-numbers`]: {
		title: "added.phones.title",
		back: "/settings/app",
	},
	[`${base}/app/chat-details`]: {
		title: "added.chatDetails.title",
		back: "/settings/app",
	},
	[`${base}/app/names`]: {
		title: "added.names.title",
		back: "/settings/app",
	},
	[`${base}/app/background`]: {
		title: "added.keepAlive.title",
		back: "/settings/app",
	},
	[`${base}/app/extras`]: {
		title: "added.extras.title",
		back: "/settings/app",
	},
	[`${base}/app/backup`]: {
		title: "added.archive.title",
		back: "/settings/app",
	},
	[`${base}/app/backup/export`]: {
		title: "added.mymeets.export.title",
		back: "/settings/app/backup",
	},
	[`${base}/app/backup/favorites`]: {
		title: "added.favorites.title",
		back: "/settings/app/backup",
	},
	[`${base}/app/backup/chats`]: {
		title: "added.oldChats.title",
		back: "/settings/app/backup",
	},
	[`${base}/app/backup/chats/[accountId]`]: {
		title: "added.oldChats.title",
		back: "/settings/app/backup/chats",
	},
	[`${base}/app/backup/chats/[accountId]/[chatId]`]: {
		title: "added.oldChats.one",
		back: "/settings/app/backup/chats",
	},
	[`${base}/app/backup/hookbook`]: {
		title: "added.hookbook.title",
		back: "/settings/app/backup",
	},
	[`${base}/app/private`]: {
		title: "added.private.title",
		back: "/chat",
	},
	[`${base}/app/updates`]: {
		title: "settings.app.sections.updates",
		back: "/settings/app",
	},
	[`${base}/app/credits`]: {
		title: "settings.subpage.titles.credits",
		back: "/settings/app",
	},
	[`${base}/bottoming`]: {
		title: "added.health.bottom.title",
		back: "/settings/health",
	},
	[`${base}/bottoming/[prepId]`]: {
		title: "added.health.bottom.title",
		back: "/chat",
	},
	[`${base}/health`]: {
		title: "added.health.settings.title",
		back: "/chat",
	},
	[`${base}/into`]: {
		title: "added.meets.into.title",
		back: "/chat",
	},
	[`${base}/history/[personId]`]: {
		title: "added.private.person.title",
		back: "/chat",
	},
	[`${base}/stay/[planId]`]: {
		title: "added.meets.stay.title",
		back: "/chat",
	},
	[`${base}/picture/[pictureId]`]: {
		title: "added.mymeets.photo.title",
		back: "/chat",
	},
	[`${base}/details/[profileId]`]: {
		title: "added.details.title",
		back: "/settings",
	},
	[`${base}/accounts`]: {
		title: "added.accounts.title",
		back: "/settings",
	},
	[`${base}/vault`]: {
		title: "added.vault.title",
		back: "/settings",
	},
	[`${base}/vault/settings`]: {
		title: "added.vault.settings",
		back: "/settings/vault",
	},
	[`${base}/vault/[groupId]`]: {
		title: "added.vault.title",
		back: "/settings/vault",
	},
	[`${base}/moods`]: {
		title: "added.moods.title",
		back: "/settings",
	},
	[`${base}/moods/new`]: {
		title: "added.moods.new",
		back: "/settings/moods",
	},
	[`${base}/moods/[moodId]`]: {
		title: "added.moods.edit",
		back: "/settings/moods",
	},
	[`${base}/profile`]: {
		title: "settings.subpage.titles.profile",
		back: "/settings",
	},
};

export function settingsTrail(path: string): string[] {
	const route = settingsSubpages[`${base}${path.slice(SETTINGS.length)}`];
	return route === undefined ? [path] : [...settingsTrail(route.back), path];
}
