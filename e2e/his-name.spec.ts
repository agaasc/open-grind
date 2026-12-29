import { expect, type Page, test } from "@playwright/test";

import { installTauriShim, openGrid } from "./support/app";
import { seedPreferences } from "./support/app-data";
import { leaveDetails, openDetails, saveDetails } from "./support/details";
import { installChatCacheShim } from "./support/chat-cache";

declare const process: { env: Record<string, string | undefined> };

async function shot(page: Page, name: string) {
	const dir = process.env.SHOTS_DIR;
	if (!dir) return;
	await page.waitForTimeout(600);
	await page.screenshot({ path: `${dir}/name-${name}.png` });
}

const main = (page: Page) => page.locator("main:not([inert])");

async function writeNote(page: Page, note: string) {
	const add = main(page).getByRole("button", { name: "Add note" });
	const favorite = main(page).getByRole("switch", { name: /favorites$/i });
	await expect(favorite.or(add).first()).toBeVisible();
	if (!(await add.isVisible())) await favorite.first().click();
	await add.click();
	const editor = page.getByRole("dialog");
	await editor.getByRole("textbox").first().fill(note);
	await editor.getByRole("button", { name: "Save" }).click();
	await expect(editor).toHaveCount(0);
}

test("gives someone the name from the favorite note", async ({ page }) => {
	const uncaught: string[] = [];
	page.on("pageerror", (error) => uncaught.push(error.message));
	await installTauriShim(page, { platform: "ios" });
	await openGrid(page);
	await page.goto("/profile/100001");
	await writeNote(page, "Theo, architect, met at the gym with Marco");
	const offer = main(page).locator('[data-slot="name-found"]');
	await expect(offer).toContainText("Theo");
	await offer.scrollIntoViewIfNeeded();
	await shot(page, "1-offer");

	await expect(main(page).getByText("Add name")).toHaveCount(0);
	const form = await openDetails(page);
	const name = form.getByRole("textbox", { name: "Display name" });
	await form.getByRole("button", { name: "Marco" }).click();
	await expect(name).toHaveValue("Marco");
	await form.getByRole("button", { name: "Theo" }).click();
	await expect(name).toHaveValue("Theo");
	await shot(page, "2-details");
	await saveDetails(page);
	await leaveDetails(page);
	const sheet = page.getByRole("dialog");
	const heading = main(page).getByRole("heading", { level: 1 });
	await expect(heading).toContainText("Theo");
	await expect(offer).toHaveCount(0);
	await expect(
		main(page).locator('[data-slot="name-on-grindr"]'),
	).toBeVisible();
	await page.waitForTimeout(4500);
	await shot(page, "3-profile");

	await main(page).locator('[data-slot="edit-name"]').click();
	await shot(page, "4-use");
	await sheet.getByRole("button", { name: "Remove name" }).click();
	await expect(heading).not.toContainText("Theo");
	expect(uncaught).toEqual([]);
});

test("shows the name in the chats and finds him by both", async ({ page }) => {
	await installTauriShim(page, { platform: "ios" });
	await seedPreferences(page, {
		preferences: {
			details: {
				"100001": {
					...{ given: { displayName: "Theodoros" }, at: {} },
					...{ declined: [], name: null, photo: null },
				},
			},
		},
	});
	await openGrid(page);
	await page.getByRole("link", { name: /Inbox/ }).click();
	const row = main(page)
		.locator("[data-conversation-id]")
		.filter({ hasText: "Theodoros" });
	await expect(row).toHaveCount(1);
	const behind = await row
		.locator('[data-slot="name-on-grindr"]')
		.textContent();
	expect(behind).toBeTruthy();
	await shot(page, "5-chats");
	await main(page).getByRole("button", { name: "Search" }).first().click();
	const results = page.locator('[data-slot="search-results"]');
	for (const query of ["theodor", behind!]) {
		await page.getByRole("textbox", { name: "Search" }).fill(query);
		await expect(results).toContainText("Theodoros");
	}
	await shot(page, "6-search");
	await results.getByText("Theodoros").first().click();
	await expect(
		page.getByRole("heading", { name: "Theodoros" }).first(),
	).toBeVisible();
	await shot(page, "7-chat");
});

test("finds the names in all favorite notes", async ({ page }) => {
	await installTauriShim(page, { platform: "ios" });
	await openGrid(page);
	const notes = {
		100001: "Theo, architect",
		100002: "with Alex and Sam, May",
		100003: "tall, great kisser",
	};
	await page.goto("/profile/100001");
	for (const [id, note] of Object.entries(notes)) {
		await page.evaluate((path) => {
			const link = document.createElement("a");
			link.href = path;
			document.body.append(link);
			link.click();
			link.remove();
		}, `/profile/${id}`);
		await expect(page).toHaveURL(new RegExp(`${id}$`));
		await page.waitForTimeout(600);
		await writeNote(page, note);
	}
	await page.evaluate(() => {
		const link = document.createElement("a");
		link.href = "/settings/app/names";
		document.body.append(link);
		link.click();
		link.remove();
	});
	const found = main(page).getByRole("status");
	const only = main(page).getByRole("group", { name: "Where to look" });
	await expect(found).toContainText("names found");
	await shot(page, "8-everywhere");
	await only.getByRole("button", { name: "Profiles" }).click();
	await expect(found).toContainText("2 names found");
	const boxes = main(page).getByRole("checkbox");
	await expect(boxes.first()).toHaveAttribute("aria-checked", "true");
	await expect(boxes.last()).toHaveAttribute("aria-checked", "false");
	await main(page).getByRole("button", { name: "Tick all" }).click();
	await expect(boxes.last()).toHaveAttribute("aria-checked", "true");
	await main(page).getByRole("button", { name: "Untick all" }).click();
	await expect(boxes.first()).toHaveAttribute("aria-checked", "false");
	await boxes.first().click();
	await shot(page, "8-favorites");
	await main(page).getByRole("button", { name: "Change Alex" }).click();
	const sheet = page.getByRole("dialog");
	await sheet.getByRole("button", { name: "Sam" }).click();
	await sheet.getByRole("button", { name: "Save", exact: true }).click();
	await expect(boxes.last()).toHaveAttribute("aria-checked", "true");
	await main(page).getByRole("button", { name: "Save 2 names" }).click();
	await expect(found).toContainText("0 names found");
});

test("takes the name he has on his profile", async ({ page }) => {
	await installTauriShim(page, { platform: "ios" });
	await installChatCacheShim(page);
	await openGrid(page);
	// Until the chats are kept, with who is in them.
	await page.waitForTimeout(15_000);
	await page.evaluate(() => {
		const link = document.createElement("a");
		link.href = "/settings/app/names";
		document.body.append(link);
		link.click();
		link.remove();
	});
	await expect(main(page).getByRole("status")).toContainText(
		/[1-9]\d* names? found/,
	);
	await expect(
		main(page).getByText("From his profile").first(),
	).toBeVisible();
	await shot(page, "9-profiles");
});
