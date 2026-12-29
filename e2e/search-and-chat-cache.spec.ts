import { expect, type Page, test } from "@playwright/test";

import { installTauriShim, openGrid } from "./support/app";
import { installChatCacheShim } from "./support/chat-cache";

const CACHED_MS = 90_000;

const searchButton = (page: Page) =>
	page.getByRole("button", { name: "Search", exact: true });
const searchField = (page: Page) =>
	page.getByRole("textbox", { name: "Search" });
const results = (page: Page) => page.locator('[data-slot="search-results"]');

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

test("caches every chat, then finds an old message and opens it there", async ({
	page,
}) => {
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

	await page.goto("/chat");
	await searchButton(page).click();
	await searchField(page).fill("BACKLOG méssage 3");
	await page.getByRole("tab", { name: /Messages/ }).click();
	const hit = page.locator('[data-slot="message-hit"]');
	await expect(hit).toHaveCount(11, { timeout: CACHED_MS });
	await shot(page, "search-1-messages");

	await hit.last().click();
	const found = page.locator('[data-slot="message"][data-found]');
	await expect(found).toContainText("Backlog message 3", { timeout: 30_000 });
	await expect(found).toBeInViewport();
	await shot(page, "search-2-opened");

	await page.goBack();
	await expect(searchField(page)).toHaveValue("BACKLOG méssage 3");
	await expect(hit).toHaveCount(11);
	expect(uncaught).toEqual([]);
});

test("searches names in Browse and returns there", async ({ page }) => {
	await openGrid(page);
	await shot(page, "search-3-browse");
	await searchButton(page).click();
	await expect(page.getByRole("tab", { name: /Profiles/ })).toHaveAttribute(
		"aria-selected",
		"true",
	);
	await searchField(page).fill("j");
	await expect(results(page)).toContainText("Type at least 2 characters");
	await searchField(page).fill("ja");
	await expect(results(page).locator("mark").first()).toHaveText(/ja/i);
	await page.getByRole("button", { name: /more About Me texts/ }).click();
	await expect(results(page)).toContainText("Reading About Me texts");
	await shot(page, "search-4-profiles");
	await page.getByRole("button", { name: "Stop" }).click();

	await page.getByRole("button", { name: "Back" }).click();
	await expect(page).toHaveURL(/\/$/);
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

	await page.getByRole("switch").first().click();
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

test.describe("on a tablet", () => {
	test.use({ viewport: { width: 1180, height: 820 } });

	test("keeps the results beside the chat", async ({ page }) => {
		await openInbox(page);
		await searchButton(page).click();
		await searchField(page).fill("theo");
		await results(page).getByRole("link", { name: /theo/ }).last().click();
		await expect(searchField(page)).toHaveValue("theo");
		await expect(page).toHaveURL(/\/chat\/.+/);
		await expect(
			page.locator('[data-slot="message"]').first(),
		).toBeVisible();
		await shot(page, "search-5-tablet");
	});
});

test("finds messages by their date, also without a word", async ({ page }) => {
	test.setTimeout(180_000);
	await openInbox(page);
	await openChatCacheScreen(page);
	await expect(
		page.locator('[data-slot="chat-cache-progress"]'),
	).toContainText("All Chats Cached", { timeout: CACHED_MS });
	await page.goto("/chat");
	await searchButton(page).click();
	await page.getByRole("tab", { name: /Messages/ }).click();
	await expect(page.getByText(/or choose a date/)).toBeVisible();
	await page.getByRole("button", { name: "Any date" }).click();
	const dialog = page.getByRole("dialog");
	await expect(dialog.getByText("Last 7 days")).toBeVisible();
	await page.waitForTimeout(500);
	await shot(page, "date-1-choose");
	await dialog.getByRole("button", { name: "Last 12 months" }).click();
	const hit = page.locator('[data-slot="message-hit"]');
	await expect(hit.first()).toBeVisible({ timeout: 30_000 });
	const inAYear = await hit.count();
	await page.waitForTimeout(500);
	await shot(page, "date-2-year");
	// Each chat once, without a word typed.
	await page.getByRole("tab", { name: /Chats/ }).click();
	const chats = page.locator(
		'[data-slot="search-results"] a[href^="/chat/"]',
	);
	await expect(chats.nth(1)).toBeVisible();
	expect(await chats.count()).toBeLessThan(inAYear);
	await shot(page, "date-3-chats");
	await page.getByRole("tab", { name: /Messages/ }).click();

	await page.locator('[data-slot="period-picker"] button').first().click();
	await dialog.getByLabel("To", { exact: true }).fill("2001-01-02");
	await dialog.getByLabel("From", { exact: true }).fill("2001-01-01");
	await dialog.getByRole("button", { name: "Show", exact: true }).click();
	await expect(hit).toHaveCount(0);
	await page.getByRole("button", { name: "Any date" }).click();
	await expect(page.getByText(/or choose a date/)).toBeVisible();
	expect(inAYear).toBeGreaterThan(5);
});
