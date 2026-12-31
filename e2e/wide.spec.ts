import { expect, type Page, test } from "@playwright/test";

import { installTauriShim, openGrid } from "./support/app";
import { seedPreferences } from "./support/app-data";
import { openMeets, seedJournal } from "./support/meets";

declare const process: { env: Record<string, string | undefined> };

const DAY = 24 * 60 * 60_000;

test.use({ viewport: { width: 1194, height: 834 } });

async function shot(page: Page, name: string) {
	const dir = process.env.SHOTS_DIR;
	if (!dir) return;
	await page.waitForTimeout(500);
	await page.screenshot({ path: `${dir}/wide-${name}.png` });
}

test("opens someone beside the list, and health in two halves", async ({
	page,
}) => {
	const now = Date.now();
	await installTauriShim(page, { platform: "ios" });
	await seedPreferences(page, {
		preferences: {
			health: {
				vitamin: {
					at: 1,
					item: {
						...{
							kind: "medicine",
							use: "other",
							name: "Vitamin D",
						},
						...{ since: now - 9 * DAY, times: [9 * 60] },
						...{ left: 23, leftAt: now },
					},
				},
			},
		},
	});
	await seedJournal(page, {
		people: [
			{ id: "leo", name: "Leo", phone: "+30 210 0000000" },
			{ id: "sam", name: "Sam" },
		],
		meetings: [
			{
				...{ id: "one", at: now - DAY, people: ["leo"], stars: 4 },
				...{ what: ["sex"], unknownPeople: 0, protection: null },
				...{ did: [], place: "Home", address: "", note: "" },
			},
		],
	});
	await openGrid(page);
	await openMeets(page, "Met");
	const side = page.locator('[data-slot="person-beside"]');
	// The one he met last, until he taps another.
	await expect(side.getByRole("heading", { name: "Leo" })).toBeVisible();
	await shot(page, "1-meets");
	await page.getByRole("link", { name: /Sam/ }).click();
	await expect(side.getByRole("heading", { name: "Sam" })).toBeVisible();
	await expect(page).toHaveURL(/\/chat$/);

	await page
		.locator('[data-slot="inbox-tabs"]')
		.getByRole("button", { name: "Health" })
		.click();
	const parts = (at: string) => page.locator(`[data-side="${at}"]`);
	await expect(parts("start").getByText("Vitamin D").first()).toBeVisible();
	await parts("end").getByRole("button", { name: "History" }).click();
	await expect(
		parts("end").getByRole("button", { name: "History" }),
	).toHaveAttribute("aria-pressed", "true");
	await expect(parts("start").getByText("Vitamin D").first()).toBeVisible();
	await shot(page, "2-health");
});
