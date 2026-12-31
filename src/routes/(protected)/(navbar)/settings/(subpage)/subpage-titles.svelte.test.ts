// @vitest-environment jsdom

import { cleanup, render } from "@testing-library/svelte";
import { createRawSnippet } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { currentPage } = vi.hoisted(() => ({
	currentPage: { route: { id: "" }, url: new URL("http://localhost/") },
}));

vi.mock("$app/state", () => ({ page: currentPage }));
vi.mock("$app/navigation", () => ({
	afterNavigate: vi.fn(),
	beforeNavigate: vi.fn(),
}));

import { PSEUDO_TITLE } from "#lib/i18n/fixtures/pseudo-message.ts";
import { setLocale, SOURCE_LOCALE } from "#lib/i18n/index.ts";
import { resetPlatform, runningOn } from "#lib/test/platform.ts";
import SubpageLayout from "./+layout.svelte";

const GROUP = "/(protected)/(navbar)/settings/(subpage)";

const TITLES: Record<string, string> = {
	"/account": "Account Settings",
	"/account/privacy": "Privacy",
	"/account/blocked": "Blocked Users",
	"/account/hidden": "Hidden Users",
	"/albums": "My Albums",
	"/albums/new": "New Album",
	"/albums/[albumId]": "Edit Album",
	"/app": "App Settings",
	"/app/language": "Language",
	"/app/display": "Display",
	"/app/notifications": "Notifications",
	"/app/privacy": "Privacy",
	"/app/security": "Security",
	"/app/discreet-icon": "Discreet App Icon",
	"/app/chat-cache": "Chat Cache",
	"/app/phone-numbers": "Phone Numbers",
	"/app/names": "Find Names",
	"/app/chat-details": "Details from Chats",
	"/app/saved-profiles": "Saved Profiles",
	"/app/saved-profiles/settings": "Saved Profiles Settings",
	"/app/color": "Color",
	"/accounts": "Accounts",
	"/vault": "Photo Vault",
	"/vault/settings": "Vault Settings",
	"/vault/[groupId]": "Photo Vault",
	"/moods": "Mood Board",
	"/moods/new": "New mood",
	"/moods/[moodId]": "Edit Mood",
	"/details/[profileId]": "Edit details",
	"/app/background": "Background",
	"/app/extras": "Extra Features",
	"/app/backup": "Backup and Sync",
	"/app/backup/chats": "Chats from Other Accounts",
	"/app/backup/chats/[accountId]": "Chats from Other Accounts",
	"/app/backup/chats/[accountId]/[chatId]": "Saved Chat",
	"/app/backup/export": "Export",
	"/picture/[pictureId]": "Photo",
	"/app/backup/favorites": "Move Favorites",
	"/app/backup/hookbook": "Import into Meets Journal",
	"/app/private": "Meets",
	"/app/updates": "Updates",
	"/app/credits": "Credits & Licenses",
	"/health": "Health settings",
	"/into": "What I’m into",
	"/history/[personId]": "Details",
	"/profile": "Edit Profile",
};

const pageRoutes = Object.keys(import.meta.glob("./**/+page.svelte")).map(
	(file) => file.slice(1, -"/+page.svelte".length),
);

function openSubpage(route: string) {
	currentPage.route.id = `${GROUP}${route}`;
	render(SubpageLayout, {
		props: {
			data: { ourProfileId: 1 },
			params: {},
			children: createRawSnippet(() => ({ render: () => "<div></div>" })),
		},
	});
}

beforeEach(() => runningOn("windows"));

afterEach(async () => {
	cleanup();
	resetPlatform();
	document.title = "";
	await setLocale({ locale: SOURCE_LOCALE });
});

describe("settings subpages", () => {
	it("cover every page in the group", () => {
		expect(pageRoutes.toSorted()).toEqual(Object.keys(TITLES).toSorted());
	});

	it.each(Object.entries(TITLES))(
		"title %s as %s, replacing the previous title, in the active locale",
		async (route, title) => {
			document.title = "Previous Page";

			openSubpage(route);

			expect(document.title).toBe(`${title} — Open Grind`);

			await setLocale({ locale: "en-XA" });

			await vi.waitFor(() =>
				expect(document.title).toMatch(PSEUDO_TITLE),
			);
		},
	);
});
