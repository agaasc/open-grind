import { expect, type Page, test } from "@playwright/test";

import { installTauriShim, openGrid } from "./support/app";
import { seedPreferences } from "./support/app-data";

declare const process: { env: Record<string, string | undefined> };

async function shot(page: Page, name: string) {
	const dir = process.env.SHOTS_DIR;
	if (!dir) return;
	await page.waitForTimeout(500);
	await page.screenshot({ path: `${dir}/moods-${name}.png` });
}

test("prepares moods, edits one, and changes the profile to it", async ({
	page,
}) => {
	const uncaught: string[] = [];
	page.on("pageerror", (error) => uncaught.push(error.message));
	await installTauriShim(page, { platform: "ios" });
	await openGrid(page);
	await page.getByRole("link", { name: "Me", exact: true }).click();
	await page.waitForTimeout(500);
	await shot(page, "0-me");
	await page.locator('a[href="/settings/moods"]').click();
	await shot(page, "1-empty");
	await page.getByRole("button", { name: /^Start with Bottom/ }).click();
	const moods = page.locator('[data-slot="mood"]');
	await expect(moods).toHaveCount(3);
	await shot(page, "2-board");
	await page.getByRole("button", { name: "Preview of Top" }).click();
	const preview = page.getByRole("dialog");
	await expect(preview).toContainText("Your profile is not changed.");
	await shot(page, "2b-preview");

	await preview.getByRole("button", { name: "Edit" }).click();
	const form = page.locator('[data-slot="mood-form"]');
	await form
		.getByRole("textbox", { name: /^Name on Grindr/ })
		.fill("In charge");
	await form
		.getByRole("textbox", { name: "About me" })
		.fill("In charge today. Tell me what you like.");
	await shot(page, "3-edit");
	await form
		.getByRole("switch", { name: /Set the Browse filters/ })
		.scrollIntoViewIfNeeded();
	await shot(page, "3b-grid");

	// Looked at before it is saved, and nothing is lost by that.
	await form.getByRole("button", { name: "Preview" }).click();
	await expect(preview).toContainText("In charge today.");
	await preview.getByRole("button", { name: "Edit" }).click();
	await expect(
		form.getByRole("textbox", { name: /^Name on Grindr/ }),
	).toHaveValue("In charge");
	await form.getByRole("button", { name: "Save mood" }).click();

	await expect(moods.filter({ hasText: "In charge" })).toHaveCount(1);
	await page.getByRole("button", { name: "Preview of Top" }).click();
	await preview.getByRole("button", { name: "What changes" }).click();
	const changes = preview.locator('[data-slot="mood-changes"]');
	await expect(changes).toContainText("Name on Grindr");
	await expect(changes).toContainText("In charge today.");
	await expect(changes).toContainText("Browse shows");
	await expect(changes).not.toContainText("Tags");
	await expect(preview).toContainText(/Stays the same: .*Tags/);
	await shot(page, "3c-changes");
	await expect(page.getByText("On now")).toHaveCount(0);
	await preview.getByRole("button", { name: "Use Top" }).click();
	await expect(moods.filter({ hasText: "On now" })).toContainText("Top");
	await shot(page, "4-used");
	await page.getByRole("button", { name: "Preview of Top" }).click();
	await expect(preview).toContainText("On your profile now");
	await expect(preview.getByRole("button", { name: /^Use/ })).toHaveCount(0);
	await shot(page, "4b-on");
	await page.keyboard.press("Escape");
	await expect(preview).toHaveCount(0);
	await page.getByRole("link", { name: "Browse", exact: true }).click();
	await page.getByRole("button", { name: "Position", exact: true }).click();
	const positions = page.getByRole("dialog", { name: "Position" });
	await expect(
		positions.getByRole("button", { name: "Bottom", exact: true }),
	).toHaveAttribute("data-state", "on");
	await expect(
		positions.getByRole("button", { name: "Top", exact: true }),
	).toHaveAttribute("data-state", "off");
	await shot(page, "5-browse");
	expect(uncaught).toEqual([]);
});

test("saves the whole profile, and takes one over from another account", async ({
	page,
}) => {
	const pixel = "R0lGODlhAQABAIAAACRHawAAACwAAAAAAQABAAACAkQBADs=";
	await installTauriShim(page, { platform: "ios" });
	await seedPreferences(page, {
		preferences: {
			moods: {
				"42": [
					{
						...{
							id: "old",
							name: "Old me",
							displayName: "Alexandros",
						},
						...{ aboutMe: "Since 2019", sexualPosition: 3 },
						...{ lookingFor: [], profileTags: [], photos: ["x"] },
						...{
							copies: { x: pixel },
							rest: { age: 38, height: 182 },
						},
					},
				],
			},
		},
	});
	await openGrid(page);
	await page.getByRole("link", { name: "Me", exact: true }).click();
	await page.waitForTimeout(500);
	await page.locator('a[href="/settings/moods"]').click();
	const elsewhere = page.locator('[data-slot="moods-elsewhere"]');
	await expect(elsewhere).toContainText("Old me");
	await shot(page, "whole-1-start");
	await page
		.getByRole("button", { name: "Save my profile as a mood" })
		.click();
	const naming = page.getByRole("dialog");
	const save = naming.getByRole("button", { name: "Save mood" });
	await expect(save).toBeDisabled();
	await naming.getByRole("textbox").fill("Everyday");
	await shot(page, "whole-1b-name");
	await save.click();
	await expect(
		page.getByText("Mood added. Your profile stays as it is."),
	).toBeVisible();
	const moods = page.locator('[data-slot="mood"]');
	await expect(moods).toHaveCount(1);
	await expect(moods).toContainText("Everyday");
	// It looks like the profile, but nobody put it on.
	await expect(page.getByText("On now")).toHaveCount(0);
	await shot(page, "whole-2-saved");

	await elsewhere.getByRole("button", { name: "Take over" }).click();
	await expect(moods).toHaveCount(2);
	await expect(elsewhere).toHaveCount(0);
	await page.getByRole("button", { name: "Preview of Old me" }).click();
	const preview = page.getByRole("dialog");
	await expect(preview).toContainText("Alexandros, 38");
	await expect(preview).toContainText("Since 2019");
	await expect(preview.locator('img[src^="data:image"]')).toHaveCount(1);
	await shot(page, "whole-3-taken");
	await preview.getByRole("button", { name: "What changes" }).click();
	await expect(preview).toContainText("Also changes");
	await expect(preview).toContainText("Height");
	await shot(page, "whole-3b-changes");
	await preview.getByRole("button", { name: "Use Old me" }).click();
	await expect(page.getByRole("alertdialog")).toContainText(
		"Replace your whole profile?",
	);
	await shot(page, "whole-4-ask");
});

test("a new mood is only added to the list", async ({ page }) => {
	await installTauriShim(page, { platform: "ios" });
	await openGrid(page);
	await page.getByRole("link", { name: "Me", exact: true }).click();
	await page.waitForTimeout(500);
	await page.locator('a[href="/settings/moods"]').click();
	await page.getByRole("link", { name: "New mood", exact: true }).click();
	const form = page.locator('[data-slot="mood-form"]');
	await form.getByRole("textbox", { name: /^Mood name/ }).fill("iPad Test");
	await form.getByRole("button", { name: "Save mood" }).click();
	const moods = page.locator('[data-slot="mood"]');
	await expect(moods).toHaveCount(1);
	await expect(page.getByText("On now")).toHaveCount(0);
	await shot(page, "added");
	await page.getByRole("button", { name: "Preview of iPad Test" }).click();
	await page.getByRole("button", { name: "Use iPad Test" }).click();
	await expect(moods).toContainText("On now");
	expect(
		await page.evaluate(() =>
			Object.keys(localStorage).some((key) =>
				key.startsWith("chosen-mood:"),
			),
		),
	).toBe(true);
});
