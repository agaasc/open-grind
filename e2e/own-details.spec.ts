import { expect, type Page, test } from "@playwright/test";

import { DEMO_CONVERSATION, installTauriShim, openGrid } from "./support/app";
import { seedPreferences } from "./support/app-data";
import { installPhotoVaultShim } from "./support/photo-vault";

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

test("gives him a profile picture out of the vault", async ({ page }) => {
	const uncaught: string[] = [];
	page.on("pageerror", (error) => uncaught.push(error.message));
	await installTauriShim(page, { platform: "ios" });
	await installPhotoVaultShim(page);
	await page.addInitScript(() => {
		Object.assign(window, {
			__TAURI_EVENT_PLUGIN_INTERNALS__: { unregisterListener() {} },
		});
	});
	const small = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><rect width="96" height="96" fill="#246"/></svg>`;
	await page.route(/ogmedia/, (route) =>
		route.fulfill({ contentType: "image/svg+xml", body: small }),
	);
	await openGrid(page);
	await page.goto("/chat/100002:123456000");
	const photo = main(page)
		.locator('[data-slot="message"]')
		.getByRole("link", { name: "Photo" })
		.last();
	await photo.scrollIntoViewIfNeeded();
	await photo.click({ button: "right" });
	await page
		.getByRole("menu", { name: "Message actions" })
		.getByRole("menuitem", { name: "Save to vault" })
		.click();
	await expect(page.getByText("1 saved to the vault")).toBeVisible();

	await page.locator('a[href="/profile/100002"]:visible').first().click();
	const edit = main(page).locator('[data-slot="edit-details"]');
	await edit.click();
	const sheet = page.getByRole("dialog");
	const row = sheet.locator('[data-slot="picture-row"]');
	await expect(row).toContainText("From Grindr");
	await shot(page, "p1-row");
	await row.click();
	const inVault = sheet.locator('[data-slot="picture-vault"] li button');
	await expect(inVault).toHaveCount(1);
	const inChat = sheet.locator('[data-slot="picture-chat"] li button');
	await expect(inChat.first()).toBeVisible();
	const next = sheet.getByRole("button", { name: "Next" });
	await expect(next).toBeDisabled();
	await inVault.click();
	await shot(page, "p2-choose");
	await next.click();
	const stage = sheet.locator('[data-slot="picture-stage"]');
	const image = stage.locator("img");
	await expect(image).toBeVisible();
	const top = () => image.evaluate((one) => Number.parseFloat(one.style.top));
	const before = await top();
	const box = (await stage.boundingBox())!;
	await page.mouse.move(box.x + box.width / 2, box.y + 160);
	await page.mouse.down();
	await page.mouse.move(box.x + box.width / 2, box.y + 230, { steps: 5 });
	await page.mouse.up();
	expect(await top()).toBeGreaterThan(before + 60);
	await sheet.getByRole("slider").press("End");
	await expect
		.poll(() => image.evaluate((one) => one.clientWidth))
		.toBeGreaterThan(1200);
	await sheet.getByRole("slider").press("Home");
	await shot(page, "p3-move");
	await sheet.getByRole("button", { name: "Use this picture" }).click();
	await expect(row).toContainText("Your choice");
	await sheet.getByRole("button", { name: "Done" }).click();

	const label = main(page).locator('[data-slot="own-picture"]');
	await label.scrollIntoViewIfNeeded();
	await expect(label).toHaveText("Your picture");
	await expect(
		main(page).locator('[data-slot="image-carousel-scroller"] img').first(),
	).toHaveAttribute("src", /^data:image\/jpeg/);
	await shot(page, "p4-profile");
	await page.locator('nav a[href="/chat"]:visible').first().click();
	await expect(
		main(page).locator('img[src^="data:image/jpeg"]').first(),
	).toBeVisible();
	await shot(page, "p5-chats");
	await page.goBack();

	await edit.click();
	await row.click();
	await expect(sheet.last()).toContainText("On Grindr");
	await shot(page, "p6-change");
	// Another one in place of the first.
	await sheet.getByRole("button", { name: "Choose another" }).click();
	const another = sheet
		.last()
		.locator('[data-slot="picture-vault"] li button')
		.first();
	await another.click();
	await next.click();
	await expect(stage.last()).toBeVisible();
	const use = sheet.getByRole("button", { name: "Use this picture" });
	await expect(use).toBeEnabled();
	await use.click();
	await expect(row).toContainText("Your choice");
	await expect(use).toHaveCount(0);
	await row.click();
	await sheet.getByRole("button", { name: /^Remove, show/ }).click();
	await expect(row).toContainText("From Grindr");
	await sheet.getByRole("button", { name: "Done" }).click();
	await expect(label).toHaveCount(0);
	expect(uncaught).toEqual([]);
});
