import { expect, type Page, test } from "@playwright/test";

import { installTauriShim, openGrid } from "./support/app";
import { installChatCacheShim } from "./support/chat-cache";
import { installPrivateHistoryShim } from "./support/private-history";

declare const process: { env: Record<string, string | undefined> };

async function shot(page: Page, name: string) {
	const dir = process.env.SHOTS_DIR;
	if (!dir) return;
	await page.waitForTimeout(500);
	await page.screenshot({ path: `${dir}/${name}.png` });
}

test("makes a backup, restores it, and asks for another device's code", async ({
	page,
}) => {
	const uncaught: string[] = [];
	page.on("pageerror", (error) => uncaught.push(error.message));
	await installTauriShim(page, { platform: "ios" });
	await installChatCacheShim(page);
	await installPrivateHistoryShim(page);
	await openGrid(page);
	await page.getByRole("link", { name: "Me", exact: true }).click();
	await page.locator('a[href="/settings/app"]').click();
	await page.locator('a[href="/settings/app/backup"]').click();
	const main = page.locator("main:not([inert])");
	await expect(page.getByText("No backups yet")).toBeVisible();
	await page.waitForTimeout(700);
	await expect(main).toHaveCount(1);
	await expect(main).not.toContainText(/private/i);
	await shot(page, "backup-1");

	await page.getByRole("button", { name: "Create backup" }).click();
	const recovery = page.locator('[data-slot="recovery-code"]');
	await expect(recovery).toContainText("ABCD");
	await shot(page, "backup-2-code");
	await recovery.getByRole("button", { name: "I saved it" }).click();
	const rows = main.locator('[data-slot="backups"] > div');
	await expect(rows).toHaveCount(1);
	await shot(page, "backup-3-list");

	await page.getByRole("button", { name: "Show recovery code" }).click();
	await expect(recovery).toContainText("ABCD");
	await recovery.getByRole("button", { name: "I saved it" }).click();
	await expect(recovery).toHaveCount(0);

	await rows.getByRole("button", { name: "Restore" }).click();
	const dialog = page.getByRole("alertdialog");
	await expect(dialog.getByRole("textbox")).toHaveCount(0);
	await dialog.getByRole("button", { name: "Restore" }).click();
	await expect(dialog).toHaveCount(0);

	await page.getByRole("button", { name: "Import a backup file" }).click();
	await dialog.getByRole("textbox").fill("WRONG");
	await dialog.getByRole("button", { name: "Restore" }).click();
	await expect(
		page.getByText("This recovery code is not right"),
	).toBeVisible();
	await shot(page, "backup-4-other");
	await dialog.getByRole("textbox").fill("0110-ABCD-EFGH-JKMN-PQRS-TVWX");
	await dialog.getByRole("button", { name: "Restore" }).click();
	await expect(dialog).toHaveCount(0);
	expect(uncaught).toEqual([]);
});
