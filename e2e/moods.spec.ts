import { expect, type Page, test } from "@playwright/test";

import { installTauriShim, openGrid } from "./support/app";

declare const process: { env: Record<string, string | undefined> };

async function shot(page: Page, name: string) {
	const dir = process.env.SHOTS_DIR;
	if (!dir) return;
	await page.waitForTimeout(500);
	await page.screenshot({ path: `${dir}/moods-${name}.png` });
}

test("prepares moods, edits one, and changes the profile to it", async ({
	page,
}) => {
	const uncaught: string[] = [];
	page.on("pageerror", (error) => uncaught.push(error.message));
	await installTauriShim(page, { platform: "ios" });
	await openGrid(page);
	await page.getByRole("link", { name: "Me", exact: true }).click();
	await page.waitForTimeout(500);
	await shot(page, "0-me");
	await page.locator('a[href="/settings/moods"]').click();
	await shot(page, "1-empty");
	await page.getByRole("button", { name: /^Start with Bottom/ }).click();
	const moods = page.getByRole("group", { name: "Your moods" });
	await expect(moods.getByRole("button")).toHaveCount(3);
	await moods.getByRole("button", { name: "Top" }).click();
	const preview = page.locator('[data-slot="mood-preview"]');
	await expect(preview).toContainText("Top");
	await shot(page, "2-board");

	await preview.getByRole("link", { name: "Edit" }).click();
	const form = page.locator('[data-slot="mood-form"]');
	await form.getByRole("textbox", { name: "Display name" }).fill("In charge");
	await form
		.getByRole("textbox", { name: "About me" })
		.fill("In charge today. Tell me what you like.");
	await shot(page, "3-edit");
	await form.getByRole("button", { name: "Save mood" }).click();

	await moods.getByRole("button", { name: "Top" }).click();
	await expect(preview).toContainText("In charge");
	await page.getByRole("button", { name: "Use Top now" }).click();
	await expect(page.getByText("On your profile now")).toBeVisible();
	await shot(page, "4-used");
	expect(uncaught).toEqual([]);
});
