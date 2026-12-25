import { expect, type Page, test } from "@playwright/test";

import { installTauriShim } from "./support/app";
import { installChatCacheShim } from "./support/chat-cache";

const CACHED_MS = 90_000;

declare const process: { env: Record<string, string | undefined> };

async function shot(page: Page, name: string) {
	const dir = process.env.SHOTS_DIR;
	if (dir) await page.screenshot({ path: `${dir}/${name}.png` });
}

async function openInbox(page: Page) {
	await page.goto("/chat");
	await page
		.locator('[data-slot="conversation-row"]')
		.first()
		.waitFor({ timeout: 60_000 });
}

async function openChatCacheScreen(page: Page) {
	await page.getByRole("link", { name: "Me", exact: true }).click();
	await page.locator('a[href="/settings/app"]').click();
	await page.locator('a[href="/settings/app/chat-cache"]').click();
	await expect(
		page.locator('[data-slot="chat-cache-progress"]'),
	).toBeVisible();
}

test.beforeEach(async ({ page }) => {
	await installTauriShim(page, { platform: "ios" });
	await installChatCacheShim(page);
});

test("caches every chat", async ({ page }) => {
	test.setTimeout(180_000);
	const uncaught: string[] = [];
	page.on("pageerror", (error) => uncaught.push(error.message));
	await openInbox(page);
	await openChatCacheScreen(page);
	const progress = page.locator('[data-slot="chat-cache-progress"]');
	await expect(progress).toContainText("%", { timeout: 30_000 });
	await shot(page, "cache-1-caching");
	await expect(progress).toContainText("All Chats Cached", {
		timeout: CACHED_MS,
	});
	await expect(progress).toContainText("100%");
	await expect(page.getByText("Cache size")).toBeVisible();
	await shot(page, "cache-2-done");

	expect(uncaught).toEqual([]);
});

test("pauses, clears, and switches off", async ({ page }) => {
	await openInbox(page);
	await openChatCacheScreen(page);
	const progress = page.locator('[data-slot="chat-cache-progress"]');
	await page.getByRole("button", { name: "Pause" }).click();
	await expect(progress).toContainText("Paused");
	await page.getByRole("button", { name: "Resume" }).click();
	await expect(progress).toContainText("%", { timeout: 30_000 });

	await page.getByRole("button", { name: "Clear cache" }).click();
	await page
		.getByRole("alertdialog")
		.getByRole("button", { name: "Clear cache" })
		.click();
	await expect(progress).toContainText("Paused");
	await expect(progress).toContainText("0 chats found");

	await page.getByRole("switch").click();
	await expect(progress).toContainText("Off");
	await shot(page, "cache-4-off");
});

test("shows the cache in the app settings", async ({ page }) => {
	await openInbox(page);
	await page.getByRole("link", { name: "Me", exact: true }).click();
	await page.locator('a[href="/settings/app"]').click();
	await expect(
		page.locator('a[href="/settings/app/chat-cache"]'),
	).toContainText(/chats/, { timeout: 30_000 });
	await shot(page, "cache-3-settings");
});
