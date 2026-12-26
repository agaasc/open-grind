import { expect, type Page, test } from "@playwright/test";

import { installTauriShim, openGrid } from "./support/app";
import { seedPreferences } from "./support/app-data";

declare const process: { env: Record<string, string | undefined> };

async function shot(page: Page, name: string) {
	const dir = process.env.SHOTS_DIR;
	if (!dir) return;
	await page.waitForTimeout(500);
	await page.screenshot({ path: `${dir}/city-${name}.png` });
}

const athens = { name: "Athens", region: "Greece", lat: 37.98, lon: 23.73 };
const berlin = { name: "Berlin", region: "Germany", lat: 52.52, lon: 13.4 };

test("gives a profile a city, and filters Browse and the inbox by it", async ({
	page,
}) => {
	const uncaught: string[] = [];
	page.on("pageerror", (error) => uncaught.push(error.message));
	await installTauriShim(page, { platform: "ios" });
	await seedPreferences(page, {
		preferences: {
			cities: {
				// In the inbox of the demo, and someone from far away.
				"100001": { city: berlin, at: 1, name: "Sam", photo: null },
				"7": { city: berlin, at: 1, name: "Max", photo: null },
				"8": { city: athens, at: 1, name: "Nikos", photo: null },
			},
		},
	});
	await openGrid(page);
	const tile = page.locator(
		'main:not([inert]) [data-slot="grid-cells"] a[href^="/profile/"]',
	);
	await tile.nth(4).click();
	const city = page.locator('main:not([inert]) [data-slot="profile-city"]');
	await city.first().scrollIntoViewIfNeeded();
	await expect(city.first()).toContainText("Add city");
	await shot(page, "1-profile");
	await city.first().click();
	const search = page.getByRole("dialog");
	await expect(search.getByRole("button", { name: "Athens" })).toBeVisible();
	await search.getByRole("searchbox").fill("berl");
	const results = page.locator('[data-slot="city-results"]');
	await expect(results.getByRole("button")).toHaveCount(3);
	await shot(page, "2-search");
	await results.getByRole("button", { name: /Berlin Germany/ }).click();
	await expect(
		page.getByText("Berlin is set. Only you see it."),
	).toBeVisible();
	await expect(city.first()).toContainText("Berlin");
	await shot(page, "3-set");

	await page.goBack();
	await page.getByRole("button", { name: "City", exact: true }).click();
	const drawer = page.getByRole("dialog", { name: "City" });
	await expect(drawer.getByRole("button", { name: /^Berlin/ })).toContainText(
		"3",
	);
	await drawer.getByRole("button", { name: /^Berlin/ }).click();
	await shot(page, "4-choose");
	await drawer.getByRole("button", { name: "Apply" }).click();
	await expect(tile).toHaveCount(1);
	const elsewhere = page.locator('[data-slot="city-elsewhere"]');
	await elsewhere.scrollIntoViewIfNeeded();
	await expect(elsewhere).toContainText("Max");
	await expect(elsewhere).not.toContainText("Nikos");
	await shot(page, "5-browse");

	await page
		.getByRole("link", { name: /^Inbox/ })
		.first()
		.click();
	await page.getByRole("button", { name: "City", exact: true }).click();
	await page
		.getByRole("dialog", { name: "City" })
		.getByRole("button", { name: /^Berlin/ })
		.click();
	await page
		.getByRole("dialog", { name: "City" })
		.getByRole("button", { name: "Apply" })
		.click();
	const rows = page.locator('[data-slot="conversation-row"]');
	await expect(rows.first()).toContainText("Berlin");
	expect(await rows.count()).toBeLessThan(3);
	await shot(page, "6-inbox");
	expect(uncaught).toEqual([]);
});

test("gives everyone in Browse without a city the same one", async ({
	page,
}) => {
	await installTauriShim(page, { platform: "ios" });
	await seedPreferences(page, {
		preferences: {
			cities: {
				"7": { city: berlin, at: 1, name: "Max", photo: null },
				"8": { city: athens, at: 1, name: "Nikos", photo: null },
			},
		},
	});
	await openGrid(page);
	const city = page.getByRole("button", { name: "City", exact: true });
	await city.click();
	const drawer = page.getByRole("dialog");
	const everyone = drawer.getByRole("button", { name: /^Set city for/ });
	const count = Number(/(\d+) pe/.exec(await everyone.innerText())?.[1]);
	expect(count).toBeGreaterThan(3);
	await shot(page, "7-entry");
	await everyone.click();
	await expect(
		drawer.getByText("Nearest to where you are now"),
	).toBeVisible();
	await drawer.getByRole("button", { name: "Search another city" }).click();
	await page.getByRole("searchbox").last().fill("berl");
	await page
		.locator('[data-slot="city-results"]')
		.getByRole("button", { name: /Berlin Germany/ })
		.click();
	await expect(drawer.getByText(`${count} people get Berlin`)).toBeVisible();
	await shot(page, "8-choose");
	await drawer.getByRole("button", { name: /^Set for/ }).click();
	await expect(
		page.getByText(`Berlin is set for ${count} people`),
	).toBeVisible();
	await shot(page, "9-done");
	await page.getByRole("button", { name: "Undo" }).click();
	await city.click();
	await expect(everyone).toContainText(`${count} people within 10 km`);
});
