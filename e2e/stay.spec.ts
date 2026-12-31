import { expect, type Page, test } from "@playwright/test";

import { installTauriShim, openGrid } from "./support/app";
import { seedPreferences } from "./support/app-data";
import { openMeets, seedJournal } from "./support/meets";

declare const process: { env: Record<string, string | undefined> };

const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;
/** A Friday, half an hour after midnight. */
const NOW = new Date(2027, 0, 1, 0, 30).getTime();

async function shot(page: Page, name: string) {
	const dir = process.env.SHOTS_DIR;
	if (!dir) return;
	await page.waitForTimeout(500);
	await page.screenshot({ path: `${dir}/stay-${name}.png` });
}

const session = (id: string, at: number, more = {}) => ({
	...{ id, at, people: ["leo"], stars: 4, what: ["sex"] },
	...{ unknownPeople: 0, protection: "none", did: ["Oral"] },
	...{ place: "", address: "", note: "" },
	...more,
});
const STAY = {
	...{ id: "stay", people: ["leo"], time: "time", place: "My place" },
	at: new Date(2027, 0, 2, 12).getTime(),
	until: new Date(2027, 0, 5, 10).getTime(),
	agreed: ["Bareback"],
};
const LEO = { id: "leo", name: "Leo", verdict: "regular" };

async function open(page: Page, at: number, journal: object) {
	await page.clock.install({ time: at });
	await installTauriShim(page, { platform: "ios" });
	await seedPreferences(page, { preferences: { health: {} } });
	await seedJournal(page, { people: [LEO], ...journal });
	await openGrid(page);
}

test("plans several days with someone", async ({ page }) => {
	await open(page, NOW, {});
	await openMeets(page, "Met");
	await page.getByRole("button", { name: "Plan a meet" }).click();
	const sheet = page.getByRole("dialog", { name: "Plan a meet" });
	await sheet.getByRole("button", { name: "Add people" }).click();
	await sheet.getByRole("list").getByRole("button", { name: "Leo" }).click();
	await sheet.getByRole("button", { name: "Done" }).click();
	await sheet.getByRole("button", { name: "Several days" }).click();
	await expect(sheet.getByLabel("From")).toHaveValue("2027-01-02T12:00");
	await expect(sheet.getByLabel("Until")).toHaveValue("2027-01-04T10:00");
	await sheet.getByLabel("Until").fill("2027-01-01T10:00");
	await expect(sheet.getByRole("button", { name: "Save" })).toBeDisabled();
	await sheet.getByLabel("Until").fill("2027-01-05T10:00");
	await shot(page, "1-plan");
	// The end moves along.
	await sheet.getByLabel("From").fill("2027-01-03T12:00");
	await expect(sheet.getByLabel("Until")).toHaveValue("2027-01-06T10:00");
	await sheet.getByRole("button", { name: "Save" }).click();
	await expect(sheet).toBeHidden();
	await page
		.getByRole("group", { name: "Parts of Meets" })
		.getByRole("button", { name: "Next" })
		.click();
	await expect(page.locator('[data-slot="plans"]')).toContainText(
		"Jan 3 to Jan 6",
	);
	await shot(page, "2-next");
});

test("logs what they do while he is there, and all of it once he left", async ({
	page,
}) => {
	const uncaught: string[] = [];
	page.on("pageerror", (error) => uncaught.push(error.message));
	const now = new Date(2027, 0, 3, 16, 10).getTime();
	await open(page, now, {
		plans: [STAY],
		meetings: [
			session("one", now - 27 * HOUR),
			session("two", now - 6 * HOUR, { did: ["Oral", "Toys"] }),
			session("old", now - 40 * DAY),
		],
	});
	await openMeets(page, "Next");
	const card = page.locator('[data-slot="stay-now"]');
	await expect(card).toContainText("With Leo");
	await expect(card).toContainText("Day 2 of 4, until Tuesday, 10:00 AM");
	await expect(card).toContainText("2 times so far, last 10:10 AM");
	await expect(page.locator('[data-slot="plans"]')).toHaveCount(0);
	await shot(page, "3-now");

	await card.getByRole("button", { name: "Sex" }).click();
	const sheet = page.getByRole("dialog", { name: "Sex with Leo" });
	await expect(
		sheet.getByRole("button", { name: "Bareback", exact: true }),
	).toHaveAttribute("aria-pressed", "true");
	await expect(
		sheet.getByRole("button", { name: "Now", exact: true }),
	).toHaveAttribute("aria-pressed", "true");
	await shot(page, "4-log");
	await sheet.getByRole("button", { name: "Last night" }).click();
	await expect(sheet.getByLabel("When").last()).toHaveValue(
		"2027-01-02T23:00",
	);
	await sheet.getByRole("button", { name: "Save", exact: true }).click();
	await expect(card).toContainText("3 times so far");

	await openMeets(page, "Met");
	await expect(page.locator('[data-slot="private-people"]')).toContainText(
		"met 2 times, sex 4 times",
	);
	await shot(page, "5-met");
	await page.getByRole("button", { name: "Calendar" }).click();
	await expect(page.locator('[data-slot="stay"]')).toContainText(
		"Jan 2 to Jan 5",
	);
	await shot(page, "6-calendar");
	await page.locator('[data-slot="stay"]').click();
	const all = page.locator('[data-slot="stay-page"]');
	await expect(all.locator('[data-slot="stay-day"]')).toHaveCount(2);
	await shot(page, "7-page");
	await all.getByRole("button", { name: "He left" }).click();
	const end = page.getByRole("dialog", { name: "How was it with Leo?" });
	await end.getByRole("button", { name: "5 of 5 stars" }).click();
	await expect(
		end.locator('[data-slot="stay-forgot"]').getByRole("button"),
	).toHaveCount(2);
	await shot(page, "8-end");
	await end.getByRole("button", { name: "Save" }).click();
	await expect(end).toBeHidden();
	await page.goBack();
	await expect(card).toHaveCount(0);
	await page.locator('[data-slot="stay"]').first().waitFor();
	await expect(page.locator('[data-slot="stay"]')).toContainText(
		"Jan 2 to Jan 3",
	);
	expect(uncaught).toEqual([]);
});

test("asks once about all of it when he has left", async ({ page }) => {
	await open(page, STAY.until + 5 * HOUR, {
		plans: [STAY],
		meetings: [session("one", STAY.at + HOUR)],
	});
	await openMeets(page, "Next");
	const asked = page.locator('[data-slot="did-you-meet"]');
	await expect(asked).toContainText("How was it with Leo?");
	await asked.getByRole("button", { name: "Rate" }).click();
	await expect(
		page.getByRole("dialog", { name: "How was it with Leo?" }),
	).toBeVisible();
});
