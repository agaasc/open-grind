import { expect, type Page, test } from "@playwright/test";

import { installTauriShim, openGrid } from "./support/app";
import { seedPreferences } from "./support/app-data";

declare const process: { env: Record<string, string | undefined> };

async function shot(page: Page, name: string) {
	const dir = process.env.SHOTS_DIR;
	if (!dir) return;
	await page.waitForTimeout(600);
	await page.screenshot({ path: `${dir}/places-${name}.png` });
}

const pin = (page: Page) =>
	page.locator('main:not([inert]) button[aria-label^="Change location"]');
const toast = (page: Page, text: string) =>
	expect(page.getByText(text)).toBeVisible();

test("keeps places by name and switches between them", async ({ page }) => {
	const uncaught: string[] = [];
	page.on("pageerror", (error) => uncaught.push(error.message));
	await installTauriShim(page, { platform: "ios" });
	await seedPreferences(page, { preferences: {} });
	await openGrid(page);

	// Without any place the pin opens the map, as it always did.
	await pin(page).first().click();
	const dialog = page.getByRole("dialog");
	const search = dialog.getByPlaceholder("Search places");
	await search.fill("Stock");
	await page.getByRole("option", { name: /Stockholm/ }).click();
	await shot(page, "1-map");
	await dialog.getByRole("button", { name: "Save this place" }).click();
	const naming = page.getByRole("dialog", { name: "Name this place" });
	await expect(naming).toContainText("Stockholm, Sweden");
	await naming.getByLabel("Name, only you see it").fill("Mum and dad");
	await shot(page, "2-name");
	await naming.getByRole("button", { name: "Save and go there" }).click();
	await toast(page, "You are at Mum and dad now");
	await expect(pin(page).first()).toContainText("Mum and dad");
	await shot(page, "3-there");

	await pin(page).first().click();
	const list = page.getByRole("dialog", { name: "Where are you?" });
	await list.getByRole("button", { name: "Choose on the map" }).click();
	await search.fill("Athens");
	await page.getByRole("option", { name: /Athens/ }).click();
	await dialog.getByRole("button", { name: "Save this place" }).click();
	await naming.getByRole("button", { name: "Home" }).click();
	await naming.getByRole("button", { name: "Only save" }).click();
	await toast(page, "Home is saved");
	await expect(pin(page).first()).toContainText("Mum and dad");

	await pin(page).first().click();
	await expect(list.getByRole("button", { pressed: true })).toContainText(
		"Mum and dad",
	);
	await shot(page, "4-list");
	await list.getByRole("button", { name: /^Home/ }).click();
	await toast(page, "You are at Home now");
	await expect(pin(page).first()).toContainText("Home");
	await page.getByRole("button", { name: "Undo" }).first().click();
	await expect(pin(page).first()).toContainText("Mum and dad");

	await pin(page).first().click();
	await list.getByRole("button", { name: "Edit" }).click();
	const edit = page.getByRole("dialog", { name: "Your places" });
	const rows = edit.getByRole("listitem");
	await expect(rows.first()).toContainText("Mum and dad");
	const handle = await edit
		.getByRole("button", { name: "Move Home" })
		.boundingBox();
	if (handle === null) throw new Error("no handle");
	const x = handle.x + handle.width / 2;
	await page.mouse.move(x, handle.y + 20);
	await page.mouse.down();
	await page.mouse.move(x, handle.y - 30, { steps: 6 });
	await page.mouse.move(x, handle.y - 60, { steps: 6 });
	await shot(page, "5-drag");
	await page.mouse.up();
	await expect(rows.first()).toContainText("Home");
	await edit.getByRole("button", { name: "Move Home" }).press("ArrowDown");
	await expect(rows.first()).toContainText("Mum and dad");
	await shot(page, "6-edit");

	await edit.getByRole("button", { name: "Change Home" }).click();
	const change = page.getByRole("dialog", { name: "Change this place" });
	await change.getByLabel("Name, only you see it").fill("My flat");
	await shot(page, "7-change");
	await change
		.getByRole("button", { name: "Change the spot on the map" })
		.click();
	await search.fill("Berlin");
	await page.getByRole("option", { name: /Berlin, Germany/ }).click();
	await dialog.getByRole("button", { name: "Use this spot" }).click();
	await expect(change).toContainText("Berlin, Germany");
	await change.getByRole("button", { name: "Save" }).click();
	await toast(page, "My flat is saved");

	await pin(page).first().click();
	await expect(list).toContainText("Berlin, Germany");
	await list.getByRole("button", { name: "Edit" }).click();
	await edit.getByRole("button", { name: "Delete Mum and dad" }).click();
	await expect(rows).toHaveCount(1);
	await toast(page, "Mum and dad is deleted");
	expect(uncaught).toEqual([]);
});
