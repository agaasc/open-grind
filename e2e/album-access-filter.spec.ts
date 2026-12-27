import { expect, type Page, test } from "@playwright/test";

import { installTauriShim, openGrid } from "./support/app";

declare const process: { env: Record<string, string | undefined> };

async function shot(page: Page, name: string) {
	const dir = process.env.SHOTS_DIR;
	if (!dir) return;
	await page.waitForTimeout(500);
	await page.screenshot({ path: `${dir}/access-${name}.png` });
}

test("shows whose chats can open an album, and takes it back", async ({
	page,
}) => {
	const uncaught: string[] = [];
	page.on("pageerror", (error) => uncaught.push(error.message));
	await installTauriShim(page, { platform: "ios" });
	await openGrid(page);
	await page
		.getByRole("link", { name: /^Inbox/ })
		.first()
		.click();
	const rows = page.locator('[data-slot="conversation-row"]');
	await expect(rows.nth(3)).toBeVisible();
	const before = await rows.count();
	await page.getByRole("button", { name: "Sees my albums" }).click();
	const lines = page.locator('[data-slot="album-access-line"]');
	await expect(lines.first()).toBeVisible();
	expect(await rows.count()).toBeLessThan(before);
	const people = await lines.count();
	await shot(page, "1-list");
	await lines.first().getByRole("button", { name: "Stop sharing" }).click();
	await expect(page.getByText(/can no longer open the album/)).toBeVisible();
	await expect(lines).toHaveCount(people - 1);
	const end = page.locator('[data-slot="album-access-end"]');
	if (people > 1) {
		await end
			.getByRole("button", { name: /^Stop sharing with/ })
			.last()
			.click();
		await shot(page, "2-ask");
		await page
			.getByRole("alertdialog")
			.getByRole("button", { name: "Stop sharing" })
			.click();
	}
	await expect(end).toContainText("Nobody can see your albums now.");
	await shot(page, "3-nobody");
	await page.getByRole("button", { name: "Sees my albums" }).click();
	await expect(rows).toHaveCount(before);
	expect(uncaught).toEqual([]);
});
