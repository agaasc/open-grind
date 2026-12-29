import { expect, type Page, test } from "@playwright/test";

import { installTauriShim, openGrid } from "./support/app";
import { seedPreferences } from "./support/app-data";

declare const process: { env: Record<string, string | undefined> };

async function shot(page: Page, name: string) {
	const dir = process.env.SHOTS_DIR;
	if (!dir) return;
	await page.waitForTimeout(500);
	await page.screenshot({ path: `${dir}/extras-${name}.png` });
}

const main = (page: Page) => page.locator("main:not([inert])").last();
const extras = (page: Page) => page.goto("/settings/app/extras");
const flip = (page: Page, name: string) =>
	page.getByRole("switch", { name, exact: true }).click();

test("turns single features off and on, with what needs them", async ({
	page,
}) => {
	const uncaught: string[] = [];
	page.on("pageerror", (error) => uncaught.push(error.message));
	await installTauriShim(page, { platform: "ios" });
	await seedPreferences(page, {
		preferences: {
			details: {
				"100001": {
					...{ given: { displayName: "Theo" }, at: {}, declined: [] },
					...{ name: null, photo: null },
				},
			},
		},
	});
	await openGrid(page);
	await page.goto("/settings/app");
	const row = main(page).getByRole("link", { name: /^Extra Features/ });
	await expect(row).toContainText("34 of 35 on");
	await row.scrollIntoViewIfNeeded();
	await shot(page, "1-row");
	await row.click();
	await expect(page.getByRole("switch")).toHaveCount(35);
	await shot(page, "2-page");

	// Off until someone asks for it.
	const notices = page.getByRole("switch", {
		...{ name: "Local notifications", exact: true },
	});
	await expect(notices).not.toBeChecked();
	await notices.click();
	await expect(notices).toBeChecked();
	await notices.scrollIntoViewIfNeeded();
	await shot(page, "2b-notices");
	await notices.click();
	await expect(notices).not.toBeChecked();

	await flip(page, "Photo Vault");
	const ask = page.getByRole("alertdialog");
	await expect(ask).toContainText("Save from chats needs it");
	await shot(page, "3-ask");
	await ask.getByRole("button", { name: "Cancel" }).click();
	const one = (name: string) =>
		page.getByRole("switch", { name, exact: true });
	await expect(one("Photo Vault")).toBeChecked();
	await flip(page, "Photo Vault");
	await ask.getByRole("button", { name: "Turn off both" }).click();
	await expect(one("Photo Vault")).not.toBeChecked();
	await expect(one("Save from chats")).not.toBeChecked();
	await flip(page, "Names and details");
	await ask.getByRole("button", { name: "Turn off both" }).click();
	await flip(page, "City");
	await flip(page, "Mood Board");

	await page.goto("/settings");
	await expect(main(page)).toContainText("Albums");
	await expect(main(page)).not.toContainText(/Vault|Mood/);
	await page.goto("/profile/100001");
	await expect(
		main(page).locator('[data-slot="profile-status-row"]'),
	).toBeVisible();
	await expect(main(page)).not.toContainText("Theo");
	await expect(main(page)).not.toContainText("Add city");
	await expect(main(page)).toContainText("Add phone number");

	// What was written before is there again.
	await extras(page);
	await flip(page, "Names and details");
	await flip(page, "Save from chats");
	await expect(one("Photo Vault")).toBeChecked();
	await page.goto("/profile/100001");
	await expect(main(page)).toContainText("Theo");
	expect(uncaught).toEqual([]);
});

test("goes to the original and back to the same choice", async ({ page }) => {
	await installTauriShim(page, { platform: "ios" });
	await openGrid(page);
	const chip = page.getByRole("button", { name: "City", exact: true });
	await expect(chip.first()).toBeVisible();
	await extras(page);
	await flip(page, "Search");
	await flip(page, "Original Open Grind");
	const ask = page.getByRole("alertdialog");
	await expect(ask).toContainText("Nothing you saved is deleted");
	await shot(page, "4-original");
	await ask.getByRole("button", { name: "Turn off and restart" }).click();
	await page.waitForURL((url) => url.pathname === "/");
	await openGrid(page);
	await expect(
		page.getByRole("button", { name: "All filters" }),
	).toBeVisible();
	await expect(chip).toHaveCount(0);

	await page.goto("/settings/app");
	await main(page)
		.getByRole("link", { name: /^Extra Features/ })
		.click();
	await expect(page.getByRole("switch", { checked: true })).toHaveCount(1);
	await expect(page.getByRole("switch", { name: "City" })).toBeDisabled();
	await shot(page, "5-off");
	await flip(page, "Original Open Grind");
	await ask.getByRole("button", { name: "Turn on and restart" }).click();
	await page.waitForURL((url) => url.pathname === "/");
	await openGrid(page);
	await expect(chip.first()).toBeVisible();
	await extras(page);
	await expect(page.getByRole("switch", { checked: true })).toHaveCount(32);
	await expect(
		page.getByRole("switch", { name: "Search", exact: true }),
	).not.toBeChecked();
});
