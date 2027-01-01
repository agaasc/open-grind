import type { SubpageRoute } from "#lib/components/shared/SubpageScreen.svelte";

const base = "/(protected)/(navbar)/settings/(subpage)";

export const subpages: Readonly<Record<string, SubpageRoute>> = {
	[`${base}/history/[personId]`]: {
		title: "added.private.person.title",
		full: true,
		back: "/chat",
	},
	[`${base}/stay/[planId]`]: {
		title: "added.meets.stay.title",
		back: "/chat",
	},
	[`${base}/link/[personId]`]: {
		title: "added.mymeets.dating.add",
		back: "/chat",
	},
	[`${base}/picture/[pictureId]`]: {
		title: "added.mymeets.photo.title",
		full: true,
		back: "/vault",
	},
	[`${base}/details/[profileId]`]: {
		title: "added.details.title",
		back: "/chat",
	},
	[`${base}/vault/[groupId]`]: {
		title: "added.vault.title",
		back: "/vault",
	},
	[`${base}/into`]: { title: "added.meets.into.title", back: "/settings" },
	[`${base}/bottoming`]: {
		title: "added.health.bottom.title",
		back: "/settings/health",
	},
	[`${base}/bottoming/[prepId]`]: {
		title: "added.health.bottom.title",
		back: "/health",
	},
	[`${base}/health`]: {
		title: "added.health.settings.title",
		back: "/settings",
	},
	[`${base}/app/private`]: {
		title: "added.mymeets.settings.tags",
		back: "/settings",
	},
	[`${base}/reminders`]: {
		title: "added.meets.remind.title",
		back: "/settings",
	},
	[`${base}/app/backup`]: {
		title: "added.archive.backup.import",
		back: "/settings",
	},
	[`${base}/app/backup/folder`]: {
		title: "added.archive.sync.title",
		back: "/settings",
	},
	[`${base}/app/backup/export`]: {
		title: "added.mymeets.export.title",
		back: "/settings",
	},
	[`${base}/app/backup/hookbook`]: {
		title: "added.hookbook.title",
		back: "/settings",
	},
};
