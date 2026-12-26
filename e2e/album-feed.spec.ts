import { expect, type Page, test } from "@playwright/test";

import { installTauriShim } from "./support/app";
import { CHAT_MEDIA_HOST, serveImages } from "./support/media";
import { installPhotoVaultShim } from "./support/photo-vault";

declare const process: { env: Record<string, string | undefined> };

async function shot(page: Page, name: string) {
	const dir = process.env.SHOTS_DIR;
	if (!dir) return;
	await page.waitForTimeout(500);
	await page.screenshot({ path: `${dir}/feed-${name}.png` });
}

test.beforeEach(async ({ page }) => {
	await installTauriShim(page, { platform: "ios" });
	await installPhotoVaultShim(page);
	await serveImages(page, CHAT_MEDIA_HOST);
	await page.goto("/chat");
});

test("lists every album shared with us beside the chats", async ({ page }) => {
	const uncaught: string[] = [];
	page.on("pageerror", (error) => uncaught.push(error.message));
	const tabs = page.locator('[data-slot="inbox-tabs"]');
	await expect(tabs).toBeVisible();
	await expect(
		page.locator('[data-slot="conversation-row"]').first(),
	).toBeVisible();
	await shot(page, "1-chats");
	await tabs.getByRole("button", { name: /^Albums/ }).click();
	const tiles = page.locator('[data-slot="album-feed-tile"]');
	await expect(tiles.first()).toBeVisible();
	const all = await tiles.count();
	await shot(page, "2-albums");

	const filters = page.getByRole("toolbar", { name: "Album filters" });
	await filters.getByRole("button", { name: "Video" }).click();
	await expect(async () => {
		expect(await tiles.count()).toBeLessThan(all);
	}).toPass();
	await filters.getByRole("button", { name: "Video" }).click();
	await expect(tiles).toHaveCount(all);

	await tiles.first().locator('[data-slot="album-preview"]').click();
	await expect(page.locator(".pswp")).toBeVisible();
	await page.waitForTimeout(600);
	await shot(page, "3-open");
	await page.locator(".pswp__button--close").click();
	await expect(page.locator(".pswp")).toHaveCount(0);
	// Seen now, so it is no longer a new one.
	await expect(tabs).not.toContainText("new");
	await expect(tiles).toHaveCount(all);
	await tabs.getByRole("button", { name: "Chats" }).click();
	await expect(
		page.locator('[data-slot="conversation-row"]').first(),
	).toBeVisible();
	expect(uncaught).toEqual([]);
});

test("saves nothing from there that was shared to be seen once", async ({
	page,
}) => {
	await page
		.locator('[data-slot="inbox-tabs"]')
		.getByRole("button", { name: /^Albums/ })
		.click();
	await page
		.locator('[data-slot="album-feed-tile"]')
		.filter({ has: page.locator('a[href="/profile/100250"]') })
		.locator('[data-slot="album-preview"]')
		.first()
		.click();
	await page
		.locator(".pswp")
		.getByRole("button", { name: "Save", exact: true })
		.click();
	await expect(page.getByText(/to be seen once/)).toBeVisible();
	await expect(page.locator('[data-slot="save-panel"]')).toHaveCount(0);
});

test("takes away the access to several albums at once", async ({ page }) => {
	await page
		.locator('[data-slot="inbox-tabs"]')
		.getByRole("button", { name: /^Albums/ })
		.click();
	const tiles = page.locator('[data-slot="album-feed-tile"]');
	await expect(tiles.first()).toBeVisible();
	const all = await tiles.count();
	await page.getByRole("button", { name: "Select", exact: true }).click();
	const toggles = page.getByRole("button", { name: /^Select the album of/ });
	await toggles.nth(0).click();
	await toggles.nth(1).click();
	await expect(page.getByText("2 selected")).toBeVisible();
	await shot(page, "4-select");
	await page.getByRole("button", { name: "Remove", exact: true }).click();
	const dialog = page.getByRole("alertdialog");
	await expect(dialog).toContainText("2 albums");
	await shot(page, "5-ask");
	await dialog.getByRole("button", { name: "Remove my access" }).click();
	await expect(
		page.getByText("You no longer have access to 2 albums"),
	).toBeVisible();
	await expect(tiles).toHaveCount(all - 2);
	await expect(toggles).toHaveCount(0);
	await shot(page, "6-done");
});
