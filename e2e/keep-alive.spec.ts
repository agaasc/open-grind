import { expect, test } from "@playwright/test";

import { installTauriShim, openGrid } from "./support/app";

declare const process: { env: Record<string, string | undefined> };

test("keeps the app running once it is switched on", async ({ page }) => {
	const uncaught: string[] = [];
	page.on("pageerror", (error) => uncaught.push(error.message));
	await installTauriShim(page, { platform: "ios" });
	await openGrid(page);
	await page.goto("/settings/app");
	await page.locator('a[href="/settings/app/background"]').click();
	const keep = page.getByRole("switch", { name: /Keep the app running/ });
	await expect(keep).not.toBeChecked();
	await expect(page.getByText(/While this is off/)).toBeVisible();
	await keep.click();
	const long = page.getByRole("radio", { name: /Until the work is done/ });
	await expect(long).toBeChecked();
	await page.waitForTimeout(500);
	if (process.env.SHOTS_DIR)
		await page.screenshot({
			path: `${process.env.SHOTS_DIR}/alive-1-on.png`,
		});
	await page.getByRole("radio", { name: /^Always/ }).click();
	await expect(page.getByRole("radio", { name: /^Always/ })).toBeChecked();
	await keep.click();
	await expect(long).toHaveCount(0);
	expect(uncaught).toEqual([]);
});
