import { expect, type Page, test } from "@playwright/test";

import { installTauriShim, openGrid } from "./support/app";

const CHATS = '[data-slot="conversations-scroller"]';
const ALBUMS = '[data-slot="album-feed"]';
const GRID = ".pull-scroller";

test.use({ viewport: { width: 390, height: 560 } });

const topOf = (page: Page, scroller: string) =>
	page
		.locator(scroller)
		.first()
		.evaluate((element) => element.scrollTop);

async function scrollDown(page: Page, scroller: string) {
	await page
		.locator(scroller)
		.first()
		.evaluate((element) => element.scrollTo({ top: 250 }));
	await expect.poll(() => topOf(page, scroller)).toBeGreaterThan(100);
}

const tab = (page: Page, href: string) =>
	page.locator(`[data-slot="navbar-tabs"] a[href="${href}"]`);

test("a tap on Inbox goes back to the top of the chats and of the albums", async ({
	page,
}) => {
	await installTauriShim(page, { platform: "ios" });
	await page.goto("/chat");
	await page.locator('[data-slot="conversation-row"]').first().waitFor();
	await scrollDown(page, CHATS);
	await tab(page, "/chat").click();
	await expect.poll(() => topOf(page, CHATS)).toBe(0);
	await expect(page).toHaveURL(/\/chat$/);

	await page
		.locator('[data-slot="inbox-tabs"]')
		.getByRole("button", { name: /^Albums/ })
		.click();
	await page.locator('[data-slot="album-feed-tile"]').first().waitFor();
	await scrollDown(page, ALBUMS);
	await tab(page, "/chat").click();
	await expect.poll(() => topOf(page, ALBUMS)).toBe(0);
});

test("a tap on Browse goes back to the top of the grid", async ({ page }) => {
	await installTauriShim(page, { platform: "ios" });
	await openGrid(page);
	await page.locator('a[href^="/profile/"]').first().waitFor();
	await scrollDown(page, GRID);
	await tab(page, "/").click();
	await expect.poll(() => topOf(page, GRID)).toBe(0);
});

test("the first tap opens the tab where it was left, the second goes up", async ({
	page,
}) => {
	await installTauriShim(page, { platform: "ios" });
	await page.goto("/chat");
	await page.locator('[data-slot="conversation-row"]').first().waitFor();
	await scrollDown(page, CHATS);
	const left = await topOf(page, CHATS);
	await tab(page, "/interest").click();
	await expect(page).toHaveURL(/\/interest/);
	await tab(page, "/chat").click();
	await expect(page).toHaveURL(/\/chat$/);
	await expect.poll(() => topOf(page, CHATS)).toBe(left);
	await page.waitForTimeout(800);
	expect(await topOf(page, CHATS)).toBe(left);
	await tab(page, "/chat").click();
	await expect.poll(() => topOf(page, CHATS)).toBe(0);
});
