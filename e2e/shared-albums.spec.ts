import { expect, type Page, test } from "@playwright/test";

import { DEMO_CONVERSATION, installTauriShim } from "./support/app";
import { CHAT_MEDIA_HOST, serveImages } from "./support/media";
import { installPhotoVaultShim } from "./support/photo-vault";

declare const process: { env: Record<string, string | undefined> };

async function shot(page: Page, name: string) {
	const dir = process.env.SHOTS_DIR;
	if (!dir) return;
	await page.waitForTimeout(500);
	await page.screenshot({ path: `${dir}/shared-${name}.png` });
}

test.beforeEach(async ({ page }) => {
	await installTauriShim(page, { platform: "ios" });
	await installPhotoVaultShim(page);
	await serveImages(page, CHAT_MEDIA_HOST);
});

test("shows all albums of a chat behind one button", async ({ page }) => {
	const uncaught: string[] = [];
	page.on("pageerror", (error) => uncaught.push(error.message));
	await page.goto(DEMO_CONVERSATION);
	const button = page.locator('[data-slot="shared-albums-button"]');
	await expect(button).toBeVisible();
	await shot(page, "1-button");
	await button.click();
	const albums = page.locator('[data-slot="shared-albums"]');
	const tiles = albums.locator('[data-slot="album-preview"]');
	await expect(tiles).toHaveCount(1);
	await shot(page, "2-page");
	await tiles.first().click();
	const viewer = page.locator(".pswp");
	await expect(viewer).toBeVisible();
	await page.waitForTimeout(600);
	await shot(page, "3-open");
	await viewer.getByRole("button", { name: "Save", exact: true }).click();
	await page
		.locator('[data-slot="save-panel"]')
		.getByRole("button", { name: "Whole album to vault" })
		.click();
	await expect(page.getByText(/saved to the vault/)).toBeVisible({
		timeout: 20_000,
	});
	await page.locator(".pswp__button--close").click();
	await expect(viewer).toHaveCount(0);
	await expect(albums).toBeVisible();
	await albums.getByRole("button", { name: "Close" }).click();
	await expect(albums).toHaveCount(0);
	expect(uncaught).toEqual([]);
});

test("saves nothing that he shares with a limit", async ({ page }) => {
	// Someone in the demo who shares an album to be seen once.
	await page.goto("/chat/100250:123456000");
	await page.locator('[data-slot="shared-albums-button"]').click();
	await page
		.locator('[data-slot="shared-albums"] [data-slot="album-preview"]')
		.first()
		.click();
	await page
		.locator(".pswp")
		.getByRole("button", { name: "Save", exact: true })
		.click();
	await expect(page.getByText(/to be seen once/)).toBeVisible();
	await expect(page.locator('[data-slot="save-panel"]')).toHaveCount(0);
});

test("has no button where nothing is shared", async ({ page }) => {
	await page.goto("/chat/100777:123456000");
	await expect(page.locator('[data-slot="message"]').first()).toBeVisible();
	await page.waitForTimeout(800);
	await expect(
		page.locator('[data-slot="shared-albums-button"]'),
	).toHaveCount(0);
});

test("takes away our access and leaves the message", async ({ page }) => {
	await page.goto(DEMO_CONVERSATION);
	const button = page.locator('[data-slot="shared-albums-button"]');
	await expect(button).toBeVisible();
	const message = page
		.getByRole("article")
		.filter({ has: page.locator('[data-slot="album-preview"]') })
		.first();
	const messages = await page.getByRole("article").count();
	await message.click({ button: "right", position: { x: 40, y: 40 } });
	await expect(page.getByRole("menuitem", { name: /Delete/ })).toBeVisible();
	await shot(page, "4-menu");
	await page.getByRole("menuitem", { name: "Remove my access" }).click();
	await expect(page.getByText(/no longer have access/)).toBeVisible();
	await expect(button).toHaveCount(0);
	await expect(page.getByRole("article")).toHaveCount(messages);
	await expect(
		page.getByText("You removed your access").first(),
	).toBeVisible();
	await shot(page, "5-gone");
});
