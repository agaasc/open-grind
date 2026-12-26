import { expect, type Page, test } from "@playwright/test";

import { installTauriShim, openGrid } from "./support/app";
import { seedPreferences } from "./support/app-data";

declare const process: { env: Record<string, string | undefined> };

async function shot(page: Page, name: string) {
	const dir = process.env.SHOTS_DIR;
	if (!dir) return;
	await page.waitForTimeout(600);
	await page.screenshot({ path: `${dir}/rnd-${name}.png` });
}

test("shows only posts up to a distance", async ({ page }) => {
	const uncaught: string[] = [];
	page.on("pageerror", (error) => uncaught.push(error.message));
	await installTauriShim(page, { platform: "ios" });
	await seedPreferences(page, { preferences: {} });
	await openGrid(page);
	await page.locator('nav a[href="/right-now"]').first().click();
	await expect(page).toHaveURL(/right-now/);
	const list = page.locator(
		'main:not([inert]) [data-slot="right-now-scroller"]',
	);
	const posts = list.locator("ul > li");
	await expect(posts.first()).toBeVisible({ timeout: 15_000 });
	const all = await posts.count();
	const chip = (name: string) =>
		page.getByRole("toolbar").getByRole("button", { name, exact: true });
	await chip("Max distance").first().click();
	const drawer = page.getByRole("dialog", { name: "Distance" });
	await drawer.getByRole("slider").press("Home");
	await expect(drawer).toContainText("Within 0.5 km");
	await drawer.getByRole("button", { name: "Apply" }).click();
	const end = list.locator('[data-slot="distance-end"]');
	await end.scrollIntoViewIfNeeded();
	expect(await posts.count()).toBeLessThan(all);
	await shot(page, "1-near");
	await end.getByRole("button", { name: "No limit" }).click();
	await expect(end).toHaveCount(0);
	await expect(chip("Max distance").first()).toBeVisible();
	expect(uncaught).toEqual([]);
});
