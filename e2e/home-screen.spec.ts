import { expect, test } from "@playwright/test";

import { installTauriShim, openGrid } from "./support/app";

declare const process: { env: Record<string, string | undefined> };

test("offers names that come with their own icon", async ({ page }) => {
	await installTauriShim(page, { platform: "ios" });
	await openGrid(page);
	await page.getByRole("link", { name: "Me", exact: true }).click();
	await page.locator('a[href="/settings/app"]').click();
	await page.locator('a[href="/settings/app/security"]').click();
	await page.locator('a[href="/settings/app/home-screen"]').click();
	const add = page.getByRole("button", { name: "Add to Home Screen" });
	await expect(page.getByRole("button", { name: "Planner" })).toBeVisible();
	await expect(add).toBeEnabled();
	await page.waitForTimeout(500);
	const shot = async (name: string) => {
		if (process.env.SHOTS_DIR)
			await page.screenshot({
				path: `${process.env.SHOTS_DIR}/homescreen-${name}.png`,
			});
	};
	await shot("1");

	await page.getByRole("button", { name: "Your own" }).click();
	await expect(add).toBeDisabled();
	await page
		.getByRole("textbox", { name: "Name under the icon" })
		.fill("Recipes");
	await page.locator('input[type="file"]').setInputFiles({
		name: "photo.png",
		mimeType: "image/png",
		buffer: Buffer.from(
			"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
			"base64",
		),
	});
	await expect(add).toBeEnabled();
	await shot("2");
});
