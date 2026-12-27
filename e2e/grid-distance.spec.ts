import { expect, type Page, test } from "@playwright/test";

import { installTauriShim, openGrid } from "./support/app";
import { seedPreferences } from "./support/app-data";

declare const process: { env: Record<string, string | undefined> };

async function shot(page: Page, name: string) {
	const dir = process.env.SHOTS_DIR;
	if (!dir) return;
	await page.waitForTimeout(600);
	await page.screenshot({ path: `${dir}/distance-${name}.png` });
}

test("shows only people up to a distance", async ({ page }) => {
	const uncaught: string[] = [];
	page.on("pageerror", (error) => uncaught.push(error.message));
	await installTauriShim(page, { platform: "ios" });
	await seedPreferences(page, { preferences: {} });
	await openGrid(page);
	const chip = (name: string) =>
		page.getByRole("toolbar").getByRole("button", { name, exact: true });
	await chip("Distance").first().click();
	const drawer = page.getByRole("dialog", { name: "Distance" });
	const slider = drawer.getByRole("slider");
	await expect(drawer).toContainText("Within 10 km");
	await shot(page, "1-choose");
	await slider.press("Home");
	await expect(drawer).toContainText("Within 0.5 km");
	await drawer.getByRole("button", { name: "Apply" }).click();
	const end = page.locator('[data-slot="distance-end"]');
	await end.scrollIntoViewIfNeeded();
	await expect(end).toContainText("That is everyone within");
	await expect(chip("Within 0.5 km").first()).toBeVisible();
	const tiles = page.locator(
		'main:not([inert]) [data-slot="grid-cells"] a[href^="/profile/"]',
	);
	const few = await tiles.count();
	expect(few).toBeGreaterThan(0);
	await shot(page, "2-end");
	await end.getByRole("button", { name: "Show up to 1 km" }).click();
	await expect.poll(() => tiles.count()).toBeGreaterThan(few);
	await expect(chip("Within 1 km").first()).toBeVisible();

	await page.getByRole("button", { name: "All filters" }).click();
	const all = page.getByRole("dialog");
	await expect(all.getByRole("checkbox", { name: "Distance" })).toBeChecked();
	await shot(page, "3-all");
	await all.getByRole("checkbox", { name: "Distance" }).click();
	await all.getByRole("button", { name: "Apply" }).click();
	await expect(chip("Distance").first()).toBeVisible();
	await expect(end).toHaveCount(0);
	expect(uncaught).toEqual([]);
});
