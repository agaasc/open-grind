import { expect, type Locator, type Page } from "@playwright/test";

const main = (page: Page) => page.locator("main:not([inert])");

/** His details, from the menu of his profile. Answers the page with them. */
export async function openDetails(page: Page): Promise<Locator> {
	await main(page).getByRole("button", { name: "Profile menu" }).click();
	await page.locator('[data-slot="edit-details"]').click();
	const form = main(page).locator('[data-slot="details-form"]');
	await expect(form).toBeVisible();
	return form;
}

export async function leaveDetails(page: Page): Promise<void> {
	await page.goBack();
	await expect(page.locator('[data-slot="details-form"]')).toHaveCount(0);
}

export async function saveDetails(page: Page): Promise<void> {
	const bar = main(page).locator('[data-slot="save-changes-bar"]');
	await bar.getByRole("button").click();
	await expect(bar).toHaveCount(0);
}
