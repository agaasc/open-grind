import { expect, type Page, test } from "@playwright/test";

import { installTauriShim, openGrid } from "./support/app";

declare const process: { env: Record<string, string | undefined> };

async function shot(page: Page, name: string) {
	const dir = process.env.SHOTS_DIR;
	if (!dir) return;
	await page.waitForTimeout(500);
	await page.screenshot({ path: `${dir}/accounts-${name}.png` });
}

/** Two accounts besides the one in use, kept over reloads. */
async function installAccounts(page: Page) {
	await page.addInitScript(() => {
		const internals = (
			window as unknown as {
				__TAURI_INTERNALS__: {
					invoke: (cmd: string, args?: unknown) => Promise<unknown>;
				};
			}
		).__TAURI_INTERNALS__;
		const next = internals.invoke;
		const calls = () =>
			JSON.parse(sessionStorage.getItem("calls") ?? "[]") as unknown[];
		let others = [
			{ profileId: 42, lastUsed: 1766650000000, name: "Alexandros" },
			{ profileId: 43, lastUsed: 1766550000000, name: null },
		].map((account) => ({ ...account, photo: null }));
		internals.invoke = (cmd, args) => {
			switch (cmd) {
				case "other_accounts":
					return Promise.resolve(others);
				case "forget_other_account": {
					const { profileId } = args as { profileId: number };
					others = others.filter(
						(one) => one.profileId !== profileId,
					);
					return Promise.resolve(null);
				}
				case "push_helper_state":
					return Promise.resolve({
						state: sessionStorage.getItem("helper") ?? "paired",
					});
				case "push_helper_turn_on":
					sessionStorage.setItem("helper", "paired");
					return Promise.resolve({ state: "paired" });
				case "switch_account":
					sessionStorage.setItem("helper", "off");
				// falls through
				case "set_account_aside":
					sessionStorage.setItem(
						"calls",
						JSON.stringify([...calls(), [cmd, args]]),
					);
					return Promise.resolve(null);
				default:
					return next(cmd, args);
			}
		};
	});
}

test("switches, removes, and adds accounts", async ({ page }) => {
	await installTauriShim(page, { platform: "ios" });
	await installAccounts(page);
	await openGrid(page);
	await page.getByRole("link", { name: "Me", exact: true }).click();
	const row = page.locator('a[href="/settings/accounts"]');
	await expect(row).toContainText("2 more on this device");
	await page.waitForTimeout(500);
	await shot(page, "0-me");
	await row.click();
	const accounts = page.locator('[data-slot="account"]');
	await expect(accounts).toHaveCount(3);
	await expect(page.getByText(/^Three accounts are the most/)).toBeVisible();
	await expect(page.getByText(/private/i)).toHaveCount(0);
	await shot(page, "1-list");

	await page
		.getByRole("button", { name: "Remove Account 43 from this device" })
		.click();
	await page
		.getByRole("alertdialog")
		.getByRole("button", { name: "Remove from this device" })
		.click();
	await expect(accounts).toHaveCount(2);

	await page.getByRole("button", { name: "Add account" }).click();
	await expect(page.getByRole("alertdialog")).toContainText(
		"stays on this device",
	);
	await shot(page, "2-add");
	await page
		.getByRole("alertdialog")
		.getByRole("button", { name: "Cancel" })
		.click();

	await accounts
		.filter({ hasText: "Alexandros" })
		.getByRole("button", { name: "Switch" })
		.click();
	await expect
		.poll(() => page.evaluate(() => sessionStorage.getItem("calls")))
		.toContain('"switch_account",{"profileId":42');
	await page.waitForURL("**/");
	const ask = page.locator('[data-slot="ask-fast-mode"]');
	await expect(ask).toContainText("Notifications for this account?");
	await shot(page, "3-notifications");
	await ask.getByRole("button", { name: "Turn on" }).click();
	await expect(
		page.getByText("Delivered by Open Grind Notifications"),
	).toBeVisible();
	await page.reload();
	await expect(
		page.getByRole("link", { name: "Me", exact: true }),
	).toBeVisible();
	await expect(ask).toHaveCount(0);
});
