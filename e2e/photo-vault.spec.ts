import { expect, type Page, test } from "@playwright/test";

import { enterAlbum, SHARED_ALBUM } from "./support/albums";
import { DEMO_CONVERSATION, installTauriShim, openGrid } from "./support/app";
import { CHAT_MEDIA_HOST, serveImages } from "./support/media";
import { installPhotoVaultShim } from "./support/photo-vault";

declare const process: { env: Record<string, string | undefined> };

const PIXELS = [
	...[0x1f4f45, 0x24476b, 0x5a4418, 0x4b2a63, 0x5b2b2b, 0x2f3a44],
].map((color) => `#${color.toString(16)}`);

async function shot(page: Page, name: string) {
	const dir = process.env.SHOTS_DIR;
	if (!dir) return;
	await page.waitForTimeout(500);
	await page.screenshot({ path: `${dir}/vault-${name}.png` });
}

test.beforeEach(async ({ page }) => {
	await installTauriShim(page, { platform: "ios" });
	await installPhotoVaultShim(page);
	await serveImages(page, CHAT_MEDIA_HOST);
	let served = 0;
	await page.route(/ogmedia/, (route) =>
		route.fulfill({
			contentType: "image/svg+xml",
			body: `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><rect width="96" height="96" fill="${PIXELS[served++ % PIXELS.length]}"/></svg>`,
		}),
	);
});

type VaultLog = {
	refuse: string | null;
	letOut: unknown[];
	kept: string[];
};
const log = (page: Page) =>
	page.evaluate(() => (window as unknown as { __vault: VaultLog }).__vault);

test("saves an own album, shows it, and lets photos out", async ({ page }) => {
	const uncaught: string[] = [];
	page.on("pageerror", (error) => uncaught.push(error.message));
	await page.goto("/settings/albums");
	await enterAlbum(page, SHARED_ALBUM);
	await page.getByRole("button", { name: "Album menu" }).click();
	await shot(page, "01-menu");
	await page.getByRole("menuitem", { name: "Save to vault" }).click();
	const dialog = page.locator('[data-slot="save-to-vault"]');
	const tiles = dialog.getByRole("button");
	await expect(tiles.first()).toBeVisible();
	const total = await tiles.count();
	await tiles.first().click();
	await shot(page, "02-select");
	await page.getByRole("button", { name: "Save 1 to vault" }).click();
	await expect(page.getByText("1 saved to the vault")).toBeVisible();
	await page.getByRole("button", { name: "Save the whole album" }).click();
	await shot(page, "03-saving");
	await expect(
		page.getByText(new RegExp(`^${total - 1} saved to the vault`)),
	).toBeVisible({ timeout: 20_000 });
	expect((await log(page)).kept).toHaveLength(total);

	await page.getByRole("link", { name: "Open vault" }).click();
	const mine = page.locator('[data-slot="vault-section"]');
	await expect(mine).toHaveCount(1);
	await expect(
		page.getByRole("link", { name: "Vault Settings" }),
	).toBeVisible();
	await shot(page, "04-vault");
	await mine.getByRole("link").first().click();
	await page.getByRole("button", { name: /^(Photo|Video) 1$/ }).click();
	const actions = page.locator('.pswp [data-slot="vault-actions"]');
	await expect(actions).toBeVisible();
	await page.waitForTimeout(600);
	await shot(page, "05-photo");
	await actions.getByRole("button", { name: "Save to Photos" }).click();
	const ask = page.locator('[data-slot="vault-question"]');
	await expect(ask).toContainText("not locked or encrypted");
	await shot(page, "06-ask");
	await ask.getByRole("button", { name: "Save to Photos" }).click();
	await expect(page.getByText("Saved to Photos")).toBeVisible();
	expect((await log(page)).letOut).toHaveLength(1);
	await actions.getByRole("button", { name: "Share" }).click();
	await expect.poll(async () => (await log(page)).letOut.length).toBe(2);
	await page.locator(".pswp__button--close").click();
	await expect(page.locator(".pswp")).toHaveCount(0);

	await page.getByRole("button", { name: "Select", exact: true }).click();
	await page.getByRole("button", { name: /^(Photo|Video) 1$/ }).click();
	await shot(page, "07-several");
	await page.getByRole("button", { name: "Delete" }).click();
	await page
		.locator('[data-slot="vault-question"]')
		.getByRole("button", { name: "Delete" })
		.click();
	await expect(
		page.getByRole("button", { name: /^(Photo|Video) \d/ }),
	).toHaveCount(total - 1);
	expect(uncaught).toEqual([]);
});

test("keeps an album from a chat, but none with a time limit", async ({
	page,
}) => {
	await page.goto(DEMO_CONVERSATION);
	const menu = page.getByRole("menu", { name: "Message actions" });
	const albums = page.locator(
		'[data-slot="message"] [data-slot="album-preview"]',
	);
	await expect(albums.first()).toBeVisible();
	const keep = menu.getByRole("menuitem", { name: "Keep in vault" });
	const offered: boolean[] = [];
	for (let index = 0; index < (await albums.count()); index++) {
		await albums.nth(index).scrollIntoViewIfNeeded();
		await albums.nth(index).click({ button: "right" });
		await expect(menu).toBeVisible();
		offered.push(await keep.isVisible());
		if (offered.at(-1)) break;
		await page.keyboard.press("Escape");
		await expect(menu).toHaveCount(0);
	}
	expect(offered.at(-1)).toBe(true);
	await page.waitForTimeout(400);
	await shot(page, "10-keep");
	await keep.click();
	await expect(page.getByText(/saved to the vault/)).toBeVisible({
		timeout: 20_000,
	});
	await expect(menu).toHaveCount(0);
	await albums.nth(offered.length - 1).click();
	const again = page.getByRole("button", { name: "Keep in vault" });
	await expect(again).toBeVisible();
	await page.waitForTimeout(700);
	await shot(page, "11-open");
	await again.click();
	await expect(page.getByText("Already in the vault")).toBeVisible();
});

test("asks for Face ID and locks when the app is left", async ({ page }) => {
	await openGrid(page);
	await page.evaluate(() => {
		(window as unknown as { __vault: VaultLog }).__vault.refuse =
			"cancelled";
	});
	await page.getByRole("link", { name: "Me", exact: true }).click();
	await shot(page, "20-me");
	await page.locator('a[href="/settings/vault"]').click();
	const locked = page.locator('[data-slot="vault-locked"]');
	await expect(locked).toBeVisible();
	await expect(
		page.getByText("Face ID did not confirm it was you"),
	).toBeVisible();
	await shot(page, "21-locked");
	await page.evaluate(() => {
		(window as unknown as { __vault: VaultLog }).__vault.refuse = null;
	});
	await locked.getByRole("button", { name: "Unlock" }).click();
	await expect(page.getByText("Nothing saved yet")).toBeVisible();
	await page.getByRole("link", { name: "Vault Settings" }).click();
	await expect(page.getByText("Lock when I leave the app")).toBeVisible();
	await shot(page, "22-settings");
	await page.evaluate(() => {
		Object.defineProperty(document, "visibilityState", {
			configurable: true,
			get: () => "hidden",
		});
		document.dispatchEvent(new Event("visibilitychange"));
	});
	await expect(locked).toBeVisible();
});
