import { expect, test } from "@playwright/test";

import { installTauriShim, openGrid } from "./support/app";
import { installChatCacheShim } from "./support/chat-cache";

declare const process: { env: Record<string, string | undefined> };

test("filters by texts without the private history", async ({ page }) => {
	const shot = async (name: string) => {
		if (!process.env.SHOTS_DIR) return;
		await page.waitForTimeout(500);
		await page.screenshot({
			path: `${process.env.SHOTS_DIR}/texts-${name}.png`,
		});
	};
	await installTauriShim(page, { platform: "ios" });
	await installChatCacheShim(page);
	await openGrid(page);
	const tiles = page.locator(
		'main:not([inert]) [data-slot="grid-cells"] a[href^="/profile/"]',
	);
	await expect(tiles.nth(5)).toBeVisible();
	await expect(
		page.getByRole("button", { name: "History", exact: true }),
	).toHaveCount(0);
	const chip = page.getByRole("button", { name: "Chats", exact: true });
	const sheet = page.getByRole("dialog", { name: "Chats" });
	const end = page.locator(
		'main:not([inert]) [data-slot="history-filter-end"]',
	);
	await chip.click();
	await sheet.getByRole("button", { name: "Have not texted before" }).click();
	await shot("1-sheet");
	await sheet.getByRole("button", { name: "Apply" }).click();
	await expect(tiles.nth(1)).toBeVisible();
	await shot("2-grid");
	await chip.click();
	await sheet.getByRole("button", { name: "Have texted before" }).click();
	await sheet.getByRole("button", { name: "Apply" }).click();
	await expect(end).toBeVisible();
	await end.getByRole("button", { name: "Clear filter" }).click();
	await expect(tiles.nth(5)).toBeVisible();

	await page
		.getByRole("button", { name: "All filters", exact: false })
		.first()
		.click();
	const all = page.locator('[data-slot="texts-filter"]');
	await all.scrollIntoViewIfNeeded();
	await all.getByRole("button", { name: "Have not texted before" }).click();
	await shot("4-all-filters");
	await page.getByRole("button", { name: "Apply", exact: true }).click();
	await expect(tiles.nth(1)).toBeVisible();
	await chip.click();
	await expect(
		sheet.getByRole("button", { name: "Have not texted before" }),
	).toHaveAttribute("aria-pressed", "true");
	await sheet.getByRole("button", { name: "Reset" }).click();
	await sheet.getByRole("button", { name: "Apply" }).click();

	await page.locator('nav a[href="/chat"]').click();
	await page.getByRole("button", { name: "Replies", exact: true }).click();
	await expect(sheet.getByText("Have texted before")).toHaveCount(0);
	await sheet.getByRole("button", { name: "I texted, no reply" }).click();
	await sheet.getByRole("button", { name: "Apply" }).click();
	await expect(end).toBeVisible();
	await shot("3-inbox");
	await end.getByRole("button", { name: "Clear filter" }).click();
	await page.getByRole("button", { name: "Date", exact: true }).click();
	const dates = page.getByRole("dialog", { name: "Messages from" });
	await expect(dates).toBeVisible();
	await shot("5-date");
	await dates.getByRole("button", { name: "Last 12 months" }).click();
	await expect(
		page.locator('[data-slot="search-results"]').getByText("theo"),
	).toBeVisible({ timeout: 30_000 });
	await shot("6-by-date");
});
