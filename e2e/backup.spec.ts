import { expect, type Page, test } from "@playwright/test";

import { installTauriShim, openGrid } from "./support/app";
import { installChatCacheShim } from "./support/chat-cache";
import { installPrivateHistoryShim } from "./support/private-history";

declare const process: { env: Record<string, string | undefined> };

async function shot(page: Page, name: string) {
	const dir = process.env.SHOTS_DIR;
	if (!dir) return;
	await page.waitForTimeout(500);
	await page.screenshot({ path: `${dir}/${name}.png` });
}

async function openBackup(page: Page) {
	await installTauriShim(page, { platform: "ios" });
	await installChatCacheShim(page);
	await installPrivateHistoryShim(page);
	await openGrid(page);
	await page.getByRole("link", { name: "Me", exact: true }).click();
	await page.locator('a[href="/settings/app"]').click();
	await page.locator('a[href="/settings/app/backup"]').click();
	await expect(page.getByText("No backups yet")).toBeVisible();
	await page.waitForTimeout(700);
}

test("makes a backup, restores it, and asks for another device's code", async ({
	page,
}) => {
	const uncaught: string[] = [];
	page.on("pageerror", (error) => uncaught.push(error.message));
	await openBackup(page);
	const main = page.locator("main:not([inert])");
	await expect(main).toHaveCount(1);
	await expect(main).not.toContainText(/private|hookbook/i);
	await shot(page, "backup-1");

	await page.getByRole("button", { name: "Create backup" }).click();
	const recovery = page.locator('[data-slot="recovery-code"]');
	await expect(recovery).toContainText("ABCD");
	await shot(page, "backup-2-code");
	await recovery.getByRole("button", { name: "I saved it" }).click();
	const rows = main.locator('[data-slot="backups"] > div');
	await expect(rows).toHaveCount(1);
	await expect(main.locator('[data-slot="backups"]')).toContainText(
		"only inside this app",
	);
	await expect(
		rows.getByRole("button", { name: "Save a copy" }),
	).toBeVisible();
	await rows.scrollIntoViewIfNeeded();
	await shot(page, "backup-3-list");

	await page.getByRole("button", { name: "Show recovery code" }).click();
	await expect(recovery).toContainText("ABCD");
	await recovery.getByRole("button", { name: "Show QR code" }).click();
	await expect(
		recovery.getByRole("img", { name: "QR code with your recovery code" }),
	).toBeVisible();
	await shot(page, "backup-5-qr");
	await recovery.getByRole("button", { name: "I saved it" }).click();
	await expect(recovery).toHaveCount(0);

	await rows.getByRole("button", { name: "Restore" }).click();
	const dialog = page.getByRole("alertdialog");
	await expect(dialog.getByRole("textbox")).toHaveCount(0);
	await dialog.getByRole("button", { name: "Restore" }).click();
	await expect(dialog).toHaveCount(0);
	await expect(page.getByText("312 chats and 1204")).toBeVisible();
	await shot(page, "backup-8-restored");

	await page.getByRole("button", { name: "Import a file" }).click();
	await dialog.getByRole("textbox").fill("WRONG");
	await dialog.getByRole("button", { name: "Restore" }).click();
	await expect(
		page.getByText("This recovery code is not right"),
	).toBeVisible();
	await shot(page, "backup-4-other");
	await dialog.getByRole("button", { name: "Scan QR code" }).click();
	await expect(dialog.getByRole("textbox")).toHaveValue(/ABCD/);
	await dialog.getByRole("button", { name: "Restore" }).click();
	await expect(dialog).toHaveCount(0);
	expect(uncaught).toEqual([]);
});

test("puts only what is chosen into a backup, and remembers it", async ({
	page,
}) => {
	await openBackup(page);
	const parts = page.locator('[data-slot="backup-parts"]');
	const part = (name: string) =>
		parts.getByRole("button", { name: new RegExp(`^${name}`) });
	await expect(parts.getByRole("button")).toHaveCount(6);
	await expect(part("Photo Vault")).toHaveAttribute("aria-pressed", "true");
	// Nothing to choose where there is nothing.
	await expect(part("Chats from other accounts")).toHaveCount(0);
	await shot(page, "backup-6-parts");
	await part("Chats").first().click();
	await expect(part("Photos and videos in chats")).toBeDisabled();
	await part("Names, details").click();
	await page.getByRole("button", { name: /^Create backup/ }).click();
	const recovery = page.locator('[data-slot="recovery-code"]');
	await recovery.getByRole("button", { name: "I saved it" }).click();
	const asked = await page.evaluate(
		() =>
			(
				window as unknown as {
					__backupAsked: {
						settings: string;
						vault: boolean;
						extras: Record<string, unknown>;
					};
				}
			).__backupAsked,
	);
	expect(asked.vault).toBe(true);
	expect(asked.extras).toMatchObject({
		...{ chats: false, chatMedia: false, oldChats: true, profiles: true },
		names: [],
	});
	expect(Object.keys(JSON.parse(asked.settings) as object)).not.toContain(
		"phones",
	);
	await page.goBack();
	await expect(parts).toHaveCount(0);
	await page.locator('a[href="/settings/app/backup"]').click();
	await expect(part("Chats").first()).toHaveAttribute(
		"aria-pressed",
		"false",
	);
	await shot(page, "backup-7-remembered");
});

test("joins the folder of another device with its QR code", async ({
	page,
}) => {
	await openBackup(page);
	const section = page.locator('[data-slot="shared-folder"]');
	await section.getByRole("button", { name: "Choose a folder" }).click();
	await expect(section).toContainText("already used by another device");
	await shot(page, "sync-1-join");
	await section.getByRole("textbox").fill("0000");
	await section.getByRole("button", { name: "Join" }).click();
	await expect(
		page.getByText("This recovery code is not right"),
	).toBeVisible();
	await section.getByRole("button", { name: "Scan QR code" }).click();
	await expect(section).toContainText("Synced");
	await expect(section).not.toContainText(/private/i);
	const often = section.getByRole("button", { name: /How often/ });
	await expect(often).toContainText("Every hour");
	await often.click();
	await expect(page.getByRole("menuitemradio")).toHaveCount(6);
	await page.waitForTimeout(400);
	await shot(page, "sync-4-period");
	await page.getByRole("menuitemradio", { name: "Every 6 hours" }).click();
	await expect(often).toContainText("Every 6 hours");
	await page.waitForTimeout(400);
	await shot(page, "sync-2-joined");
	await section.getByRole("button", { name: "Add another device" }).click();
	await expect(
		page.getByRole("img", { name: "QR code with your recovery code" }),
	).toBeVisible();
	await shot(page, "sync-3-qr");
	await page.keyboard.press("Escape");
	await section.getByRole("button", { name: "Stop syncing" }).click();
	await expect(
		section.getByRole("button", { name: "Choose a folder" }),
	).toBeVisible();
});

test("says why iOS hands over no folder, and saves a copy instead", async ({
	page,
}) => {
	await page.addInitScript(() => {
		Object.assign(window, { __signedAs: "com.example.other" });
	});
	await openBackup(page);
	const section = page.locator('[data-slot="shared-folder"]');
	await expect(section).toContainText("com.example.other");
	await expect(
		section.getByRole("button", { name: "Choose a folder" }),
	).toHaveCount(0);
	await shot(page, "sync-4-other-name");
	await section
		.getByRole("button", { name: "Save a copy in iCloud Drive" })
		.click();
	await expect(page.getByText("Copy saved")).toBeVisible();
	await expect(page.getByText("No backups yet")).toHaveCount(0);
	await shot(page, "sync-5-saved");
});

const favorites = (page: Page) =>
	page.locator('a[href="/settings/app/backup/favorites"]');

test("lists the favorites of the old account", async ({ page }) => {
	await openBackup(page);
	await favorites(page).click();
	await shot(page, "favorites-1-intro");
	await page.getByRole("button", { name: "List my favorites" }).click();
	await expect(page.getByText(/^\d+ favorites$/)).toBeVisible({
		timeout: 60_000,
	});
	await expect(page.getByText("sign out, sign in")).toBeVisible();
	await shot(page, "favorites-2-listed");
});

test("adds them to the new account, five at first", async ({ page }) => {
	await page.addInitScript(() => {
		const people = Array.from({ length: 12 }, (_, index) => ({
			...{ id: 9_000_001 + index, name: `Person ${index + 1}` },
			...{ note: index === 0 ? "Met at the beach" : "", phone: "" },
			photo: null,
		}));
		const list = { kind: "favorites", from: 1, at: 1766650000000, people };
		Object.assign(window, { __favorites: JSON.stringify({ list }) });
	});
	await openBackup(page);
	await favorites(page).click();
	await page.getByRole("button", { name: "Start with 5 people" }).click();
	await expect(page.getByText(/Adding slowly/)).toBeVisible({
		timeout: 60_000,
	});
	await shot(page, "favorites-3-running");
	await page.getByRole("button", { name: "Pause" }).click();
	await expect(page.getByText("Paused")).toBeVisible();
});

test("imports a Hookbook backup into the private history", async ({ page }) => {
	await page.addInitScript(() => {
		const partner = (id: string, assets: string[] = []) => ({
			...{ id, name: `Partner ${id}`, phone: "", address: "" },
			...{ note: "", archived: false, addedAt: 1766650000000, assets },
		});
		const activity = (id: string, partners: string[]) => ({
			...{ id, at: Date.now() - 86_400_000, partners, note: "" },
			...{ unknownPartners: 0, protection: "condom", stars: 5 },
			...{ tags: ["Kiss"], place: "Boat", address: "" },
		});
		Object.assign(window, {
			__incoming: "hookbook",
			__hookbook: {
				partners: [partner("1", ["Avatars/a"]), partner("2")],
				activities: [activity("7", ["1", "2"]), activity("8", ["1"])],
				tagGroups: [{ name: "Intimacy", tags: ["Kiss"] }],
				missingMedia: 3,
			},
		});
	});
	await openBackup(page);
	await page.getByRole("button", { name: "Import a file" }).click();
	await page.getByRole("button", { name: "Continue with Face ID" }).click();
	await page
		.locator('[data-slot="recovery-code"]')
		.getByRole("button", { name: "I saved it" })
		.click();
	await expect(
		page.getByText("2 people and 2 meetings are new."),
	).toBeVisible();
	await shot(page, "hookbook-1");
	await page.getByRole("button", { name: "Import all" }).click();
	await page.getByRole("link", { name: "Show people" }).click();
	const people = page.locator('[data-slot="private-people"] a');
	await expect(people).toHaveCount(2);
	await shot(page, "hookbook-2-people");
	await people.first().click();
	const link = page.getByRole("button", { name: "Link to a Grindr profile" });
	await link.click();
	const dialog = page.getByRole("dialog");
	await dialog.getByRole("list").getByRole("button").first().click();
	await expect(link).toHaveCount(0);
	await page.waitForTimeout(500);
	await shot(page, "hookbook-3-linked");
});
