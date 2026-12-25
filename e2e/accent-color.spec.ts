import { expect, type Page, test } from "@playwright/test";

import { DEMO_CONVERSATION, installTauriShim, openGrid } from "./support/app";

declare const process: { env: Record<string, string | undefined> };

async function shot(page: Page, name: string) {
	const dir = process.env.SHOTS_DIR;
	if (!dir) return;
	await page.waitForTimeout(500);
	await page.screenshot({ path: `${dir}/${name}.png` });
}

const variable = (page: Page, name: string) =>
	page.evaluate(
		(property) =>
			getComputedStyle(document.documentElement)
				.getPropertyValue(property)
				.trim(),
		name,
	);

test("replaces the yellow with a chosen color, and resets it", async ({
	page,
}) => {
	await installTauriShim(page, { platform: "ios" });
	await openGrid(page);
	const yellow = await variable(page, "--primary");
	await page.getByRole("link", { name: "Me", exact: true }).click();
	await page.locator('a[href="/settings/app"]').click();
	await page.locator('a[href="/settings/app/display"]').click();
	await page.locator('a[href="/settings/app/color"]').click();
	await page.getByRole("button", { name: "Pink" }).click();
	expect(await variable(page, "--primary")).toBe("#f368ae");
	await shot(page, "accent-1-pink");

	await page.getByRole("slider", { name: "Hue" }).fill("212");
	await expect
		.poll(() => variable(page, "--message-bubble-in"))
		.toBe("#d4d4d8");
	await shot(page, "accent-2-blue");

	await page.getByRole("link", { name: "Browse", exact: true }).click();
	await shot(page, "accent-3-grid");
	await page.getByRole("link", { name: /Inbox/ }).click();
	await shot(page, "accent-4-inbox");
	await page.locator(`a[href="${DEMO_CONVERSATION}"]`).first().click();
	await expect(page.locator('[data-slot="message"]').first()).toBeVisible();
	await shot(page, "accent-5-chat");

	await page.goBack();
	await page.getByRole("link", { name: "Me", exact: true }).click();
	await page.locator('a[href="/settings/app"]').click();
	await page.locator('a[href="/settings/app/display"]').click();
	await page.locator('a[href="/settings/app/color"]').click();
	await page.getByRole("button", { name: "Reset" }).click();
	expect(await variable(page, "--primary")).toBe(yellow);
});
