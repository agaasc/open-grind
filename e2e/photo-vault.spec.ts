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
	looks: number;
	refuse: string | null;
	letOut: unknown[];
	kept: string[];
	photos: string[];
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
	const picture = mine.locator("img").first();
	const toggle = page.getByRole("switch", { name: "Show photos" });
	const refuse = (refuseLook: boolean) =>
		page.evaluate(
			(refuseLook) =>
				Object.assign(
					(window as unknown as { __vault: object }).__vault,
					{
						refuseLook,
					},
				),
			refuseLook,
		);
	await expect(picture).toHaveClass(/blur/);
	await refuse(true);
	await toggle.click();
	await expect.poll(async () => (await log(page)).looks).toBe(1);
	await expect(toggle).not.toBeChecked();
	await expect(picture).toHaveClass(/blur/);
	await refuse(false);
	await toggle.click();
	await expect(toggle).toBeChecked();
	await expect(picture).not.toHaveClass(/blur/);
	await shot(page, "04-vault-clear");
	await toggle.click();
	await expect(picture).toHaveClass(/blur/);
	expect((await log(page)).looks).toBe(2);
	await mine.getByRole("link").first().click();
	await page.getByRole("button", { name: /^(Photo|Video) 1$/ }).click();
	const actions = page.locator('.pswp [data-slot="vault-actions"]');
	await expect(actions).toBeVisible();
	// Those are our own.
	await expect(actions.getByRole("button", { name: "Profile" })).toHaveCount(
		0,
	);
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
	const keep = menu.getByRole("menuitem", { name: "Save to vault" });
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
	const button = page.locator(".pswp").getByRole("button", {
		name: "Save",
		exact: true,
	});
	const panel = page.locator('[data-slot="save-panel"]');
	await button.click();
	await expect(panel).toBeVisible();
	await page.waitForTimeout(400);
	await shot(page, "11-open");
	await panel.getByRole("button", { name: "Cancel" }).click();
	await expect(panel).toHaveCount(0);
	await button.click();
	await panel.getByRole("button", { name: "Whole album to vault" }).click();
	await expect(page.getByText("Already in the vault")).toBeVisible();
	await button.click();
	await panel.getByRole("button", { name: "Save to Photos" }).click();
	await expect(page.getByText("1 saved to Photos")).toBeVisible();
	await shot(page, "12-saved");
	expect((await log(page)).photos).toHaveLength(1);
	await button.click();
	await expect(
		panel.getByRole("link", { name: "View in vault" }),
	).toBeVisible();
	await page.locator(".pswp__button--close").click();
	await expect(page.locator(".pswp")).toHaveCount(0);
	const kept = page.locator('[data-slot="in-vault"]').first();
	await expect(kept).toBeVisible();
	await kept.click({ button: "right" });
	await expect(
		menu.getByRole("menuitem", { name: "Remove my access" }),
	).toBeVisible();
	await page.waitForTimeout(400);
	await shot(page, "15-in-vault");
	await menu.getByRole("menuitem", { name: "Add new ones to vault" }).click();
	await expect(page.getByText("Already in the vault").last()).toBeVisible();
	await kept.click({ button: "right" });
	await menu.getByRole("menuitem", { name: "View in vault" }).click();
	const inside = page.getByRole("button", { name: /^(Photo|Video) \d/ });
	await expect(inside.first()).toBeVisible();
	const all = await inside.count();
	await page.getByRole("button", { name: "Select", exact: true }).click();
	await inside.first().click();
	await page.getByRole("button", { name: "Delete" }).click();
	await page
		.locator('[data-slot="vault-question"]')
		.getByRole("button", { name: "Delete" })
		.click();
	await expect(inside).toHaveCount(all - 1);
	await page.goBack();
	// Opening the album brings it up to date by itself, with all there is.
	await page.waitForTimeout(700);
	await kept.click();
	await expect(page.locator(".pswp--open")).toBeVisible();
	await expect(page.getByText(/^1 new one of this album/)).toBeVisible();
	await shot(page, "19-updated");
	await page.locator(".pswp__button--close").click();
	await expect(page.locator(".pswp")).toHaveCount(0);
	await kept.click({ button: "right" });
	await menu.getByRole("menuitem", { name: "Remove from vault" }).click();
	await expect(page.getByText("Removed from the vault")).toBeVisible();
	await expect(page.locator('[data-slot="in-vault"]')).toHaveCount(0);
});

test("saves a single photo while it is open, and from its menu", async ({
	page,
}) => {
	await page.goto("/chat/100002:123456000");
	const photo = page
		.locator('[data-slot="message"]')
		.getByRole("link", { name: "Photo" })
		.last();
	await photo.scrollIntoViewIfNeeded();
	await photo.click();
	await page
		.locator(".pswp")
		.getByRole("button", { name: "Save", exact: true })
		.click();
	const panel = page.locator('[data-slot="save-panel"]');
	await expect(panel.getByRole("button")).toHaveCount(3);
	await page.waitForTimeout(400);
	await shot(page, "13-single");
	await panel.getByRole("button", { name: "Save to Photos" }).click();
	await expect(page.getByText("1 saved to Photos")).toBeVisible();
	await page.locator(".pswp__button--close").click();
	await expect(page.locator(".pswp")).toHaveCount(0);
	await photo.click({ button: "right" });
	const menu = page.getByRole("menu", { name: "Message actions" });
	await page.waitForTimeout(400);
	await shot(page, "14-menu");
	await menu.getByRole("menuitem", { name: "Save to vault" }).click();
	await expect(page.getByText("1 saved to the vault")).toBeVisible();
	const marks = page.locator(
		'[data-slot="message"] [data-slot="in-vault"]:visible',
	);
	await expect(marks).toHaveCount(1);
	await shot(page, "15-mark");
	await photo.click({ button: "right" });
	await expect(
		menu.getByRole("menuitem", { name: "View in vault" }),
	).toBeVisible();
	const { photos, kept } = await log(page);
	expect([photos.length, kept.length]).toEqual([1, 1]);

	await menu.getByRole("menuitem", { name: "View in vault" }).click();
	const whose = page.locator('main:not([inert]) [data-slot="vault-profile"]');
	await expect(whose).toHaveAttribute("href", "/profile/100002");
	await page.waitForTimeout(700);
	await shot(page, "16-whose");
	await page.getByRole("button", { name: "Photo 1" }).click();
	const actions = page.locator('.pswp [data-slot="vault-actions"]');
	await page.waitForTimeout(600);
	await shot(page, "17-profile");
	await actions.getByRole("button", { name: "Profile" }).click();
	await expect(page).toHaveURL(/\/profile\/100002/);
	await expect(page.locator(".pswp")).toHaveCount(0);
	await page.waitForTimeout(700);
	await shot(page, "18-there");
	await page.goBack();
	await whose.click();
	await expect(page).toHaveURL(/\/profile\/100002/);
});
