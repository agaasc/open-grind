import { expect, type Page, test } from "@playwright/test";

import { DEMO_CONVERSATION, installTauriShim } from "./support/app";
import { CHAT_MEDIA_HOST, serveImages } from "./support/media";
import { installPhotoVaultShim } from "./support/photo-vault";

declare const process: { env: Record<string, string | undefined> };

async function shot(page: Page, name: string) {
	const dir = process.env.SHOTS_DIR;
	if (!dir) return;
	await page.waitForTimeout(500);
	await page.screenshot({ path: `${dir}/from-${name}.png` });
}

test.beforeEach(async ({ page }) => {
	await installTauriShim(page, { platform: "ios" });
	await installPhotoVaultShim(page);
	await serveImages(page, CHAT_MEDIA_HOST);
});

const kept = (page: Page) =>
	page.evaluate(
		() =>
			(window as unknown as { __vault: { kept: string[] } }).__vault.kept
				.length,
	);

test("saves what one person sent, as chosen", async ({ page }) => {
	const uncaught: string[] = [];
	page.on("pageerror", (error) => uncaught.push(error.message));
	await page.goto(DEMO_CONVERSATION);
	await page.getByRole("button", { name: "Save from this chat" }).click();
	const sheet = page.locator('[data-slot="save-from-chats"]');
	const box = (name: string) =>
		sheet.getByRole("checkbox", { name, exact: true });
	const save = sheet.getByRole("button", { name: "Save to vault" });
	await expect(box("All")).toBeChecked();
	await shot(page, "1-one");
	await box("All").click();
	await expect(box("Photos they sent")).not.toBeChecked();
	await expect(save).toBeDisabled();
	await box("Photos they sent").click();
	await box("Videos they sent").click();
	await expect(box("All")).not.toBeChecked();
	await box("Albums they sent").click();
	await expect(box("All")).toBeChecked();
	await save.click();
	await shot(page, "2-toast");
	const done = page.locator('[data-slot="saved-from-chats"]');
	await expect(done).toBeVisible({ timeout: 40_000 });
	await shot(page, "3-done");
	expect(await kept(page)).toBeGreaterThan(0);
	await done.getByRole("button", { name: "Done" }).click();
	await expect(done).toHaveCount(0);
	expect(uncaught).toEqual([]);
});

test("saves from all chats, or only from some", async ({ page }) => {
	await page.goto("/settings/vault");
	await page.getByRole("button", { name: /^Save from chats/ }).click();
	const sheet = page.locator('[data-slot="save-from-chats"]');
	const who = sheet.getByRole("button", { name: /Choose$/ });
	await expect(who).toContainText(/All [1-9]\d* chats/, { timeout: 60_000 });
	await shot(page, "4-all");
	await who.click();
	await sheet.getByRole("button", { name: "Select none" }).click();
	await sheet.getByRole("checkbox").first().click();
	await shot(page, "5-choose");
	await sheet.getByRole("button", { name: "Use this chat" }).click();
	await expect(who).toContainText(/1 of \d+ chats/);
	await sheet.getByRole("button", { name: "Save to vault" }).click();
	const saving = page.locator('[data-slot="saving-from-chats"]');
	await expect(saving).toContainText("Chat 1 of 1");
	await shot(page, "6-saving");
	await saving.getByRole("button", { name: "Stop" }).click();
	await expect(page.locator('[data-slot="saved-from-chats"]')).toBeVisible({
		timeout: 40_000,
	});
	await shot(page, "7-stopped");
});

test("offers it only in a chat in which he sent something", async ({
	page,
}) => {
	const button = page.getByRole("button", { name: "Save from this chat" });
	await page.goto(DEMO_CONVERSATION);
	await expect(button).toBeVisible();
	await page.goto("/chat/100009:123456000");
	await expect(
		page.locator('main:not([inert]) [data-slot="message"]').first(),
	).toBeVisible();
	await page.waitForTimeout(1000);
	await expect(button).toHaveCount(0);
});
