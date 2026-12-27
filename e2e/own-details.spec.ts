import { expect, type Page, test } from "@playwright/test";

import { DEMO_CONVERSATION, installTauriShim, openGrid } from "./support/app";
import { seedPreferences } from "./support/app-data";

declare const process: { env: Record<string, string | undefined> };

async function shot(page: Page, name: string) {
	const dir = process.env.SHOTS_DIR;
	if (!dir) return;
	await page.waitForTimeout(600);
	await page.screenshot({ path: `${dir}/details-${name}.png` });
}

const main = (page: Page) => page.locator("main:not([inert])");

test("shows what we know as if it were his profile", async ({ page }) => {
	const uncaught: string[] = [];
	page.on("pageerror", (error) => uncaught.push(error.message));
	await installTauriShim(page, { platform: "ios" });
	await openGrid(page);
	await page.goto("/profile/100001");
	const edit = main(page).locator('[data-slot="edit-details"]');
	await expect(edit).toHaveText("Add details");
	await edit.scrollIntoViewIfNeeded();
	await shot(page, "1-profile");
	await edit.click();
	const sheet = page.getByRole("dialog");
	await expect(sheet).toContainText("Details of");
	await shot(page, "2-list");

	const row = (name: string) =>
		sheet.getByRole("button", { name: new RegExp(`^${name}`) });
	await row("Position").click();
	await expect(sheet.getByRole("radio")).toHaveCount(6);
	await shot(page, "3-position");
	await sheet.getByRole("radio", { name: "Vers Top" }).click();
	const own = sheet.locator('[data-slot="own-detail"]');
	await expect(own).toHaveText("Vers Top");
	await expect(row("Position")).toContainText("On Grindr: Side");

	await row("Weight").click();
	await sheet.getByRole("textbox").fill("500");
	const save = sheet.getByRole("button", { name: "Save", exact: true });
	await expect(save).toBeDisabled();
	await sheet.getByRole("textbox").fill("82,5");
	await save.click();
	await row("Meet at").click();
	await sheet.getByRole("checkbox").first().click();
	await save.click();
	await row("Tags").click();
	await sheet.getByRole("checkbox", { name: "Music" }).click();
	await shot(page, "4-tags");
	await save.click();
	await row("Last tested").click();
	await sheet.locator('input[type="date"]').fill("2026-11-05");
	await save.click();
	await expect(own).toHaveCount(5);
	await shot(page, "5-added");
	await row("Name").click();
	const naming = page.getByRole("dialog");
	await naming.getByRole("textbox").fill("Theo");
	await naming.getByRole("button", { name: "Save", exact: true }).click();
	await expect(
		page.getByRole("dialog", { name: "Details of Theo" }),
	).toBeVisible();
	await expect(sheet).toHaveCount(1);
	await sheet.getByRole("button", { name: "Done" }).click();
	await expect(edit).toHaveText("Edit details");
	await expect(main(page)).toContainText("Vers Top");
	await expect(main(page)).toContainText("November 2026");
	await expect(main(page)).toContainText("Music");
	await expect(main(page).getByRole("heading", { level: 1 })).toContainText(
		"Theo",
	);
	await shot(page, "6-after");

	await edit.click();
	await row("Position").click();
	await sheet.getByRole("button", { name: "Remove what I added" }).click();
	await expect(row("Position")).toContainText("Side");
	await expect(row("Position")).not.toContainText("On Grindr");
	expect(uncaught).toEqual([]);
});

test("adds a detail from his message", async ({ page }) => {
	await installTauriShim(page, { platform: "ios" });
	await openGrid(page);
	await page.goto(DEMO_CONVERSATION);
	const theirs = main(page)
		.locator('[data-slot="message"], [data-message-id]')
		.filter({ hasText: /\w{3}/ });
	await expect(theirs.first()).toBeVisible();
	const item = page.getByRole("menuitem", { name: "Add to his profile" });
	const count = await theirs.count();
	for (let at = count - 1; at >= 0; at--) {
		await theirs.nth(at).click({ button: "right" });
		await page.waitForTimeout(400);
		if (await item.isVisible()) break;
		await page.keyboard.press("Escape");
		await page.waitForTimeout(300);
	}
	await shot(page, "7-menu");
	await item.click();
	const sheet = page.getByRole("dialog");
	await expect(sheet.locator('[data-slot="detail-quote"]')).toBeVisible();
	await shot(page, "8-from-chat");
	await sheet.getByRole("button", { name: /^Position/ }).click();
	await expect(sheet.locator('[data-slot="detail-quote"]')).toBeVisible();
	await sheet.getByRole("radio", { name: "Top", exact: true }).click();
	await expect(sheet.locator('[data-slot="own-detail"]')).toHaveText("Top");
});

test("counts the position we know in the filter of the chats", async ({
	page,
}) => {
	await installTauriShim(page, { platform: "ios" });
	const given = (sexualPosition: number) => ({
		...{ given: { sexualPosition }, at: {}, declined: [] },
		...{ name: null, photo: null },
	});
	await seedPreferences(page, {
		preferences: {
			// James says Side, for us he is a Top.
			details: { "100001": given(1) },
		},
	});
	await openGrid(page);
	await page.getByRole("link", { name: /Inbox/ }).click();
	const james = main(page)
		.locator("[data-conversation-id]")
		.filter({ hasText: "James" });
	await expect(james.first()).toBeVisible();
	await page
		.getByRole("toolbar", { name: /onversation|nbox|hat/ })
		.getByRole("button", { name: "Position" })
		.click();
	const dialog = page.getByRole("dialog");
	await shot(page, "9-filter");
	await dialog.getByText("Side", { exact: true }).click();
	await dialog.getByRole("button", { name: "Apply" }).click();
	await expect(james).toHaveCount(0);
});
