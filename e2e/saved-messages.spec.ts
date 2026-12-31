import { expect, type Page, test } from "@playwright/test";

import { installTauriShim, openGrid } from "./support/app";
import { seedPreferences } from "./support/app-data";

declare const process: { env: Record<string, string | undefined> };

async function shot(page: Page, name: string) {
	const dir = process.env.SHOTS_DIR;
	if (!dir) return;
	await page.waitForTimeout(600);
	await page.screenshot({ path: `${dir}/phrases-${name}.png` });
}

test("sends, changes and imports saved messages", async ({ page }) => {
	const uncaught: string[] = [];
	page.on("pageerror", (error) => uncaught.push(error.message));
	await installTauriShim(page, { platform: "ios" });
	const text = "On my way, 10 minutes";
	await seedPreferences(page, {
		preferences: {
			phrases: {
				device: {},
				copies: {
					"77": {
						...{ name: "Old profile", at: 1 },
						phrases: [
							{ id: "a", text },
							{ id: "b", text: "Not tonight, but good to chat" },
						],
					},
				},
			},
		},
	});
	await openGrid(page);
	await page
		.getByRole("link", { name: /^Inbox/ })
		.first()
		.click();
	await page
		.locator('[data-slot="conversation-row"] a[href^="/chat/"]')
		.first()
		.click();
	const composer = page.locator('[data-slot="message-composer"]');
	const button = composer.getByRole("button", { name: "Saved messages" });
	await expect(button).toBeVisible();
	await shot(page, "1-chat");
	await button.click();
	const sheet = page.getByRole("dialog");
	await expect(sheet.getByRole("listitem")).toHaveCount(3);
	await shot(page, "2-list");

	await sheet
		.getByRole("button", { name: "Can you host?", exact: true })
		.click();
	await expect(composer.getByRole("textbox")).toHaveValue("Can you host?");
	await expect(composer.getByRole("textbox")).toBeFocused();
	await shot(page, "3-field");
	await composer.getByRole("textbox").fill("");

	await button.click();
	await sheet
		.getByRole("button", { name: "Import from another account" })
		.click();
	await shot(page, "4-import");
	await sheet.getByRole("button", { name: /Old profile/ }).click();
	await expect(
		page.getByText("2 messages imported, only on this device"),
	).toBeVisible();
	await expect(sheet).toContainText("Only on this device");
	await shot(page, "5-imported");
	await sheet.getByRole("button", { name: `Send now: ${text}` }).click();
	await expect(sheet).toHaveCount(0);
	await expect(
		page.getByRole("main").getByText(text, { exact: true }).last(),
	).toBeVisible();

	await button.click();
	await sheet.getByRole("button", { name: "Add a message" }).click();
	await sheet.getByRole("textbox").fill("Coffee?");
	await shot(page, "6-new");
	await sheet.getByRole("button", { name: "Save" }).click();
	await expect(sheet.getByRole("listitem")).toHaveCount(6);
	await sheet.getByRole("button", { name: "Edit" }).click();
	await shot(page, "7-edit");
	await sheet.getByRole("button", { name: "Change: Coffee?" }).click();
	await sheet.getByRole("textbox").fill("Coffee or a walk?");
	await sheet.getByRole("button", { name: "Save" }).click();
	await expect(sheet.getByText("Coffee or a walk?")).toBeVisible();
	await sheet.getByRole("button", { name: `Delete: ${text}` }).click();
	await expect(sheet.getByRole("listitem")).toHaveCount(5);
	expect(uncaught).toEqual([]);
});
