import { expect, test } from "@playwright/test";

import { installTauriShim } from "./support/app";
import { openAttachments } from "./support/drawer";
import { CHAT_MEDIA_HOST, serveImages } from "./support/media";

declare const process: { env: Record<string, string | undefined> };

const LOCKED = '[data-slot="locked-album"]';

test("stops sharing a sent album from its menu, and shares it again", async ({
	page,
}) => {
	await installTauriShim(page, { platform: "ios" });
	await serveImages(page, CHAT_MEDIA_HOST);
	await openAttachments(page, { platform: "ios" });
	await page.keyboard.press("Escape");

	const menu = page.getByRole("menu", { name: "Message actions" });
	const stop = menu.getByRole("menuitem", { name: "Stop sharing" });
	const albums = page.locator(
		'[data-slot="message"] [data-slot="album-preview"]',
	);
	await expect(albums.first()).toBeVisible();
	const offered: boolean[] = [];
	for (let index = 0; index < (await albums.count()); index++) {
		await albums.nth(index).scrollIntoViewIfNeeded();
		await albums.nth(index).click({ button: "right" });
		await expect(menu).toBeVisible();
		offered.push(await stop.isVisible());
		if (offered.at(-1)) break;
		await page.keyboard.press("Escape");
		await expect(menu).toHaveCount(0);
	}
	expect(offered.at(-1)).toBe(true);
	await page.waitForTimeout(400);
	if (process.env.SHOTS_DIR)
		await page.screenshot({
			path: `${process.env.SHOTS_DIR}/album-1-menu.png`,
		});
	await stop.click();
	await expect(page.getByText(/can no longer open the album/)).toBeVisible();
	await expect(page.locator(LOCKED)).toContainText("No longer shared");
	if (process.env.SHOTS_DIR)
		await page.screenshot({
			path: `${process.env.SHOTS_DIR}/album-2-stopped.png`,
		});

	await page.locator(LOCKED).click({ button: "right" });
	await menu.getByRole("menuitem", { name: "Share again" }).click();
	await expect(page.locator(LOCKED)).toHaveCount(0);
});
