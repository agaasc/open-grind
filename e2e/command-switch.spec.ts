import { expect, test } from "@playwright/test";

import { installTauriShim, openGrid } from "./support/app";
import { seedPreferences } from "./support/app-data";

declare const process: { env: Record<string, string | undefined> };

test("leaves the command window out of Browse", async ({ page }) => {
	await installTauriShim(page, { platform: "ios" });
	await seedPreferences(page, { preferences: {} });
	await openGrid(page);
	const button = page.getByRole("button", { name: "Command Center" });
	await expect(button).toHaveCount(1);
	await page.goto("/settings/app/display");
	const choice = page.getByRole("switch", { name: /^Command window/ });
	await expect(choice).toBeChecked();
	await choice.click();
	await expect(choice).not.toBeChecked();
	const dir = process.env.SHOTS_DIR;
	if (dir) await page.screenshot({ path: `${dir}/command-switch.png` });
	await page
		.getByRole("link", { name: /^Browse/ })
		.first()
		.click();
	await expect(
		page.locator('[data-slot="grid-cell"], [role="gridcell"]').first(),
	).toBeVisible();
	await expect(button).toHaveCount(0);
	await page.keyboard.press("Control+k");
	await expect(page.getByRole("dialog")).toHaveCount(0);
});
