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

const card = (page: Page) => page.locator('main:not([inert]) [data-slot="private-history"]');
const title = (page: Page, name: string) =>
	page.getByRole("heading", { level: 1, name, exact: true });

/** Waits until the screens stopped sliding. */
async function expectTitle(page: Page, name: string) {
	await expect(title(page, name)).toBeVisible();
	await expect(page.locator("nav h1")).toHaveCount(1);
	await page.waitForTimeout(400);
}

async function openAppSettings(page: Page) {
	await page.getByRole("link", { name: "Me", exact: true }).click();
	await page.locator('a[href="/settings/app"]').click();
	await expectTitle(page, "App Settings");
}

async function holdTitle(page: Page, ms = 3300) {
	const box = (await page.locator("nav h1").boundingBox())!;
	await page.mouse.move(box.x + 20, box.y + box.height / 2);
	await page.mouse.down();
	await page.waitForTimeout(ms);
	await page.mouse.up();
}

async function turnOn(page: Page) {
	await openAppSettings(page);
	await holdTitle(page);
	await page.getByRole("button", { name: "Turn on" }).click();
	await expect(page.locator('[data-slot="recovery-code"]')).toContainText(
		"ABCD",
	);
	await shot(page, "private-1-code");
	await page.getByRole("button", { name: "I saved it" }).click();
	await expectTitle(page, "Private App Settings");
}

async function openFirstProfile(page: Page) {
	await page.getByRole("link", { name: "Browse", exact: true }).click();
	const tile = page.locator('a[href^="/profile/"]').nth(4);
	await tile.click();
	await statusButton(page).waitFor();
	await page.waitForTimeout(600);
}

const statusButton = (page: Page) =>
	page.locator('main:not([inert]) [data-slot="status-button"]').first();

async function holdStatus(page: Page) {
	await statusButton(page).dispatchEvent("contextmenu", {
		button: 2,
	});
	if (!(await page.getByRole("menu").isVisible())) {
		const box = (await statusButton(page).boundingBox())!;
		const session = await page.context().newCDPSession(page);
		const point = { x: box.x + 20, y: box.y + 20 };
		await session.send("Input.dispatchTouchEvent", {
			type: "touchStart",
			touchPoints: [point],
		});
		await page.waitForTimeout(700);
		await session.send("Input.dispatchTouchEvent", {
			type: "touchEnd",
			touchPoints: [],
		});
	}
	await expect(page.getByRole("menu")).toBeVisible();
}

test.beforeEach(async ({ page }) => {
	await installTauriShim(page, { platform: "ios" });
	await installChatCacheShim(page);
	await installPrivateHistoryShim(page);
	await openGrid(page);
});

test("opens only from a long hold on the title", async ({ page }) => {
	await openAppSettings(page);
	await expect(page.getByText("Private")).toHaveCount(0);
	await holdTitle(page, 1500);
	await expectTitle(page, "App Settings");
	await holdTitle(page);
	await expectTitle(page, "Private App Settings");
	await shot(page, "private-0-intro");
});

test("sets statuses, logs a meeting, and hides all of it", async ({ page }) => {
	const uncaught: string[] = [];
	page.on("pageerror", (error) => uncaught.push(error.message));
	await turnOn(page);
	await shot(page, "private-2-settings");
	await openFirstProfile(page);

	await holdStatus(page);
	await shot(page, "private-3-menu");
	await page.getByRole("menuitem", { name: /^Met/ }).click();
	await expect(card(page).first()).toContainText("No meetings yet");

	await card(page)
		.first()
		.getByRole("button", { name: "Add meeting" })
		.click();
	const editor = page.getByRole("dialog", { name: "Add Meeting" });
	await editor.getByRole("button", { name: "No condom" }).click();
	await editor.getByRole("button", { name: "4 of 5 stars" }).click();
	await editor.getByRole("button", { name: "Topping" }).click();
	await editor.getByRole("tab", { name: /He did/ }).click();
	await editor.getByRole("button", { name: "Oral" }).click();
	await editor.getByRole("button", { name: "Hotel" }).click();
	await shot(page, "private-4-editor");
	await editor.getByRole("button", { name: "Save" }).click();
	await expect(editor).toBeHidden();
	const shown = card(page).first();
	await expect(shown).toContainText("Met 1 time");
	await expect(shown).toContainText("No condom");
	await expect(shown).toContainText("I did Topping");
	await expect(shown).toContainText("He did Oral");
	await shown.scrollIntoViewIfNeeded();
	await shot(page, "private-5-card");

	await holdStatus(page);
	await page.getByRole("menuitem", { name: /^He’s not interested/ }).click();
	await page.getByRole("button", { name: "Ghosted me" }).click();
	await shot(page, "private-6-reason");
	await page.getByRole("button", { name: "Save" }).click();
	await expect(shown).toContainText("He’s not interested");
	await expect(shown).toContainText("Met 1 time");

	await page.goBack();
	const badge = page.locator(
		'a[href^="/profile/"] [data-slot="private-status"]',
	);
	await expect(badge.first()).toHaveAttribute("data-status", "notIntoMe");
	await shot(page, "private-7-grid");

	await openAppSettings(page);
	await holdTitle(page);
	await page.getByRole("switch").first().click();
	await expectTitle(page, "App Settings");
	await page.getByRole("link", { name: "Browse", exact: true }).click();
	await expect(badge).toHaveCount(0);
	await shot(page, "private-8-hidden");

	await openAppSettings(page);
	await holdTitle(page);
	await expectTitle(page, "Private App Settings");
	await page.getByRole("link", { name: "Browse", exact: true }).click();
	await expect(badge.first()).toBeVisible();
	expect(uncaught).toEqual([]);
});

test("needs the recovery code once Face ID has changed", async ({ page }) => {
	await turnOn(page);
	await page.getByRole("switch").first().click();
	await expectTitle(page, "App Settings");
	await page.evaluate(() => {
		(
			window as unknown as { __faceId: { answers: string } }
		).__faceId.answers = "keyLost";
	});
	await holdTitle(page);
	await expect(page.getByText("Recovery Code Needed")).toBeVisible();
	const field = page.getByRole("textbox", { name: "Recovery code" });
	await field.fill("WRONG");
	await page.getByRole("button", { name: "Open" }).click();
	await expect(
		page.getByText("This recovery code is not right"),
	).toBeVisible();
	await field.fill("0110-ABCD-EFGH-JKMN-PQRS-TVWX");
	await page.getByRole("button", { name: "Open" }).click();
	await expect(page.getByRole("switch").first()).toBeVisible();
});
